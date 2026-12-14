"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Crosshair,
  Database,
  Download,
  Loader2,
  MapPin,
  Plug,
  Radar,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Square,
  TrendingUp,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";

import {
  buildBasesCsv,
  classifyShield,
  formatRelativeAge,
  formatUtcShort,
  getBaseSnapshotsManifest,
  searchAndFilterBases,
  type BaseFilterKind,
  type BaseRecord,
  type BaseSnapshotPayload,
  type HuntHit,
  type HuntStatus,
  type LiveServerInfo,
} from "@/lib/base-finder";

import { ReportBackgroundEffects, ReportFooter } from "./report-shell";
import { SectionHeading } from "./section-heading";
import { SiteHeader } from "./site-header";

const LS_BACKEND_URL = "lz_base_finder_backend_url";
const LS_BACKEND_TOKEN = "lz_base_finder_backend_token";

const FILTER_OPTIONS: { id: BaseFilterKind; label: string }[] = [
  { id: "all", label: "All HQ" },
  { id: "unshielded", label: "Unshielded" },
  { id: "shield", label: "Shielded" },
  { id: "shield24", label: "Shield ≤ 24h" },
  { id: "shield-expired", label: "Dropped < 24h" },
  { id: "farm", label: "Nearby Farm" },
];

const LEVEL_OPTIONS = [0, 15, 20, 24, 27, 30] as const;

function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export function BaseFinderView() {
  const manifest = useMemo(() => getBaseSnapshotsManifest(), []);
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";

  // Static snapshot state
  const [selectedServer, setSelectedServer] = useState<number>(
    manifest.servers[0]?.serverId ?? 838,
  );
  const [snapshotCache, setSnapshotCache] = useState<Record<number, BaseSnapshotPayload>>({});
  const [loadingSnap, setLoadingSnap] = useState<boolean>(false);
  const [snapError, setSnapError] = useState<string>("");

  // Search & filters
  const [query, setQuery] = useState<string>("");
  const [kind, setKind] = useState<BaseFilterKind>("all");
  const [alliance, setAlliance] = useState<string>("");
  const [minLevel, setMinLevel] = useState<number>(0);
  const [centerX, setCenterX] = useState<string>("500");
  const [centerY, setCenterY] = useState<string>("500");
  const [radius, setRadius] = useState<string>("120");
  const [pageSize, setPageSize] = useState<number>(100);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");
  const [showChanges, setShowChanges] = useState<boolean>(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  // Hybrid Live Companion state
  const [showCompanion, setShowCompanion] = useState<boolean>(false);
  const [backendUrl, setBackendUrl] = useState<string>("http://127.0.0.1:8787");
  const [backendToken, setBackendToken] = useState<string>("");
  const [connected, setConnected] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [connError, setConnError] = useState<string>("");
  const [dataSource, setDataSource] = useState<"snapshot" | "live">("snapshot");
  const [liveServers, setLiveServers] = useState<LiveServerInfo[]>([]);
  const [liveItems, setLiveItems] = useState<BaseRecord[]>([]);
  const [liveLastSeen, setLiveLastSeen] = useState<number>(0);
  const [liveLoading, setLiveLoading] = useState<boolean>(false);

  // Real-time Spiral Hunt state
  const [huntQuery, setHuntQuery] = useState<string>("");
  const [huntServer, setHuntServer] = useState<string>(String(manifest.servers[0]?.serverId ?? 837));
  const [huntStatus, setHuntStatus] = useState<HuntStatus | null>(null);
  const [huntHits, setHuntHits] = useState<HuntHit[]>([]);
  const [huntError, setHuntError] = useState<string>("");
  const sseRef = useRef<EventSource | null>(null);

  // Hydrate saved companion settings & tick clock every 60s
  useEffect(() => {
    try {
      const savedUrl = localStorage.getItem(LS_BACKEND_URL);
      const savedTok = localStorage.getItem(LS_BACKEND_TOKEN);
      if (savedUrl) setBackendUrl(savedUrl);
      if (savedTok) setBackendToken(savedTok);
    } catch {
      // ignore storage errors
    }
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Load selected static snapshot JSON lazily
  useEffect(() => {
    if (dataSource !== "snapshot") return;
    const meta = manifest.servers.find((s) => s.serverId === selectedServer);
    if (!meta || snapshotCache[selectedServer]) return;

    let cancelled = false;
    setLoadingSnap(true);
    setSnapError("");
    fetch(`${basePath}/data/bases/${meta.file}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BaseSnapshotPayload>;
      })
      .then((data) => {
        if (!cancelled) {
          setSnapshotCache((prev) => ({ ...prev, [selectedServer]: data }));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSnapError(err instanceof Error ? err.message : "Failed to load snapshot");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSnap(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedServer, dataSource, manifest.servers, snapshotCache, basePath]);

  const authHeaders = useCallback(
    (tok = backendToken): Record<string, string> =>
      tok.trim() ? { Authorization: `Bearer ${tok.trim()}` } : {},
    [backendToken],
  );

  // Fetch Live DB entities when switched to Live source
  const fetchLiveEntities = useCallback(
    async (serverId: number, url = backendUrl, tok = backendToken) => {
      const base = cleanBaseUrl(url);
      if (!base) return;
      setLiveLoading(true);
      try {
        const res = await fetch(
          `${base}/api/entities?server=${encodeURIComponent(String(serverId))}&limit=5000`,
          { headers: authHeaders(tok) },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          server: number;
          lastSeen: number;
          items: BaseRecord[];
        };
        setLiveItems(data.items ?? []);
        setLiveLastSeen(data.lastSeen ?? 0);
      } catch (err) {
        setConnError(err instanceof Error ? err.message : "Failed to load live entities");
      } finally {
        setLiveLoading(false);
      }
    },
    [backendUrl, backendToken, authHeaders],
  );

  useEffect(() => {
    if (connected && dataSource === "live") {
      void fetchLiveEntities(selectedServer);
    }
  }, [connected, dataSource, selectedServer, fetchLiveEntities]);

  // Manage SSE stream when connected
  const attachSse = useCallback((url: string, tok: string) => {
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
    const base = cleanBaseUrl(url);
    const qs = tok.trim() ? `?token=${encodeURIComponent(tok.trim())}` : "";
    try {
      const es = new EventSource(`${base}/api/hunt/stream${qs}`);
      es.addEventListener("init", (ev) => {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          status: HuntStatus;
          hits: HuntHit[];
        };
        setHuntStatus(payload.status);
        setHuntHits(payload.hits ?? []);
      });
      es.addEventListener("status", (ev) => {
        setHuntStatus(JSON.parse((ev as MessageEvent).data) as HuntStatus);
      });
      es.addEventListener("progress", (ev) => {
        setHuntStatus(JSON.parse((ev as MessageEvent).data) as HuntStatus);
      });
      es.addEventListener("hit", (ev) => {
        const hit = JSON.parse((ev as MessageEvent).data) as HuntHit;
        setHuntHits((prev) => [...prev, hit]);
      });
      es.addEventListener("done", (ev) => {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          status: HuntStatus;
          hits: HuntHit[];
        };
        setHuntStatus(payload.status);
        setHuntHits(payload.hits ?? []);
      });
      sseRef.current = es;
    } catch {
      // Polling fallback below will still keep hunt state fresh
    }
  }, []);

  useEffect(() => {
    return () => {
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
    };
  }, []);

  // Polling fallback while hunt is active
  useEffect(() => {
    if (!connected || !huntStatus?.active) return;
    const base = cleanBaseUrl(backendUrl);
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`${base}/api/hunt/status`, { headers: authHeaders() });
        if (!res.ok) return;
        const data = (await res.json()) as { status: HuntStatus; hits: HuntHit[] };
        setHuntStatus(data.status);
        setHuntHits(data.hits ?? []);
      } catch {
        // ignore transient poll errors
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [connected, huntStatus?.active, backendUrl, authHeaders]);

  const handleConnect = async () => {
    const base = cleanBaseUrl(backendUrl);
    if (!base) {
      setConnError("Enter your companion server URL (e.g., http://127.0.0.1:8787)");
      return;
    }
    setConnecting(true);
    setConnError("");
    try {
      const hRes = await fetch(`${base}/api/health`);
      if (!hRes.ok) throw new Error(`Health check failed (HTTP ${hRes.status})`);
      const sRes = await fetch(`${base}/api/servers`, { headers: authHeaders() });
      if (sRes.status === 401) {
        throw new Error("Invalid Access Token — copy the token shown in the lzweb terminal.");
      }
      if (!sRes.ok) throw new Error(`Server list failed (HTTP ${sRes.status})`);
      const sData = (await sRes.json()) as { servers: LiveServerInfo[] };
      const stRes = await fetch(`${base}/api/hunt/status`, { headers: authHeaders() });
      if (stRes.ok) {
        const stData = (await stRes.json()) as { status: HuntStatus; hits: HuntHit[] };
        setHuntStatus(stData.status);
        setHuntHits(stData.hits ?? []);
      }

      setLiveServers(sData.servers ?? []);
      setConnected(true);
      try {
        localStorage.setItem(LS_BACKEND_URL, base);
        localStorage.setItem(LS_BACKEND_TOKEN, backendToken.trim());
      } catch {
        // ignore
      }
      attachSse(base, backendToken);
    } catch (err) {
      setConnected(false);
      setConnError(
        err instanceof Error
          ? `${err.message} (Make sure start_live_companion.bat is running)`
          : "Connection failed",
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
    setConnected(false);
    setDataSource("snapshot");
    setHuntStatus(null);
    setConnError("");
  };

  const handleStartHunt = async () => {
    if (!connected) return;
    const q = huntQuery.trim();
    if (!q) {
      setHuntError("Enter a player name, alliance tag, or UID to hunt.");
      return;
    }
    setHuntError("");
    const base = cleanBaseUrl(backendUrl);
    try {
      const res = await fetch(`${base}/api/hunt/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ query: q, server: Number(huntServer) || 0 }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setHuntError(data.message || data.error || `HTTP ${res.status}`);
        return;
      }
      setHuntHits([]);
      setHuntStatus({
        active: true,
        mode: "hunt",
        query: q,
        server: Number(huntServer) || 0,
        stage: "connecting",
        done: 0,
        total: 0,
        ring: 0,
        hits: 0,
        err: "",
        startedAt: Math.floor(Date.now() / 1000),
        logs: [],
      });
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : "Failed to start hunt");
    }
  };

  const handleStopHunt = async () => {
    if (!connected) return;
    const base = cleanBaseUrl(backendUrl);
    try {
      await fetch(`${base}/api/hunt/stop`, { method: "POST", headers: authHeaders() });
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : "Failed to stop hunt");
    }
  };

  // Current active dataset
  const activeSnapshot = snapshotCache[selectedServer];
  const activeItems = useMemo(
    () => (dataSource === "live" && connected ? liveItems : (activeSnapshot?.items ?? [])),
    [dataSource, connected, liveItems, activeSnapshot],
  );
  const activeCapturedAt =
    dataSource === "live" && connected ? liveLastSeen : (activeSnapshot?.capturedAt ?? 0);

  // Alliance options with counts
  const allianceOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of activeItems) {
      if (item.a) map.set(item.a, (map.get(item.a) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeItems]);

  // Filtered & scored results
  const parsedCx = Number(centerX);
  const parsedCy = Number(centerY);
  const parsedR = Math.max(10, Math.min(1000, Number(radius) || 120));

  const results = useMemo(
    () =>
      searchAndFilterBases(activeItems, {
        query,
        kind,
        alliance,
        minLevel,
        centerX: kind === "farm" ? parsedCx : null,
        centerY: kind === "farm" ? parsedCy : null,
        radius: parsedR,
        nowSec,
      }),
    [activeItems, query, kind, alliance, minLevel, parsedCx, parsedCy, parsedR, nowSec],
  );

  // Summary counters for current dataset
  const summary = useMemo(() => {
    let shielded = 0;
    let dropped24 = 0;
    let lv30 = 0;
    for (const it of activeItems) {
      if (it.p > nowSec) shielded += 1;
      else if (it.p > 0 && nowSec - it.p <= 86400) dropped24 += 1;
      if (it.l >= 30) lv30 += 1;
    }
    return {
      total: activeItems.length,
      shielded,
      unshielded: activeItems.length - shielded,
      dropped24,
      lv30,
    };
  }, [activeItems, nowSec]);

  const selectedRecord = useMemo(
    () => results.find((r) => r.item.id === selectedId)?.item ?? null,
    [results, selectedId],
  );

  const visibleResults = results.slice(0, pageSize);
  const radarDots = results.slice(0, 1200);

  const copyCoords = async (x: number, y: number, key: string) => {
    const txt = `${x}:${y}`;
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? "" : cur)), 1500);
    } catch {
      // fallback ignore
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildBasesCsv(results, selectedServer, nowSec);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LastZ_Bases_Server${selectedServer}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalSnapshotHqs = manifest.servers.reduce((acc, s) => acc + s.hqCount, 0);
  const activeFreshness = formatRelativeAge(activeCapturedAt, nowSec);
  const activeDelta = activeSnapshot?.delta ?? null;
  const recentMoves = activeSnapshot?.recentMoves ?? [];
  const recentLevelUps = activeSnapshot?.recentLevelUps ?? [];
  const huntPct =
    huntStatus && huntStatus.total > 0
      ? Math.min(100, Math.round((huntStatus.done / huntStatus.total) * 100))
      : 0;

  return (
    <div id="top" className="relative min-h-screen overflow-x-clip bg-transparent text-zinc-200">
      <ReportBackgroundEffects />
      <div className="relative z-10">
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-[1180px] px-4 pb-10 sm:px-6 lg:px-8">
          {/* Hero */}
          <section className="relative pt-4 sm:pt-6">
            <div className="hero-shell px-4 pb-7 pt-4 sm:px-7 sm:pb-9 sm:pt-5">
              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="stamp">
                    <Radar className="h-3 w-3" />
                    Hybrid Base Radar
                  </span>
                  <span className="stamp stamp-gold">
                    {manifest.servers.length} Servers · {totalSnapshotHqs.toLocaleString()} HQs
                  </span>
                  <span
                    className={`stamp ${
                      connected ? "!border-emerald-500/50 !text-emerald-300" : ""
                    }`}
                  >
                    {connected ? (
                      <>
                        <Wifi className="h-3 w-3" />
                        Live Companion Online
                      </>
                    ) : (
                      <>
                        <Database className="h-3 w-3" />
                        Snapshot Mode
                      </>
                    )}
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ash">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        activeFreshness.level === "fresh"
                          ? "bg-emerald-400"
                          : activeFreshness.level === "aging"
                            ? "bg-acid"
                            : "bg-rose-400"
                      }`}
                    />
                    <Clock className="h-3 w-3 text-ash" />
                    <span>
                      {manifest.scheduleLabel ?? "Daily auto-sync at 08:00 & 20:00"} · Synced{" "}
                      {activeFreshness.label}
                    </span>
                  </span>
                </div>

                <div className="mt-5 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
                  <div className="flex items-center gap-4 sm:gap-5">
                    <div
                      aria-hidden="true"
                      className="relative flex h-[68px] w-[62px] shrink-0 items-center justify-center border border-blood/60 bg-[linear-gradient(180deg,rgba(200,16,46,0.22),rgba(16,8,8,0.92))] shadow-[0_0_24px_rgba(200,16,46,0.18)] sm:h-[80px] sm:w-[74px]"
                    >
                      <Crosshair className="h-9 w-9 text-acid-300" />
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-acid-300/90">
                        HQ Locator · Shield Tracker · Live Spiral Hunt
                      </p>
                      <h1 className="mt-1 font-display text-[28px] font-bold uppercase leading-none tracking-[0.06em] text-bone sm:text-[38px]">
                        Base <span className="text-acid">Finder</span>
                      </h1>
                      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-zinc-400">
                        Instant offline search across synced warzone HQ snapshots, plus an optional
                        hybrid live companion for real-time spiral hunting directly against the game
                        server.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCompanion((v) => !v)}
                      className={`inline-flex items-center gap-2 rounded-sm border px-3.5 py-2 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors ${
                        connected
                          ? "border-emerald-500/70 bg-emerald-950/60 text-emerald-300 hover:border-emerald-400"
                          : showCompanion
                            ? "border-acid bg-[#26140b] text-acid-300"
                            : "border-blood/70 bg-[#220b0e] text-acid-300 hover:border-acid"
                      }`}
                    >
                      {connected ? (
                        <Wifi className="h-3.5 w-3.5" />
                      ) : (
                        <Plug className="h-3.5 w-3.5" />
                      )}
                      {connected ? "Live Hunt Panel" : "Connect Live Companion"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      disabled={results.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-ash transition-colors hover:border-acid hover:text-bone disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV ({results.length})
                    </button>
                  </div>
                </div>

                {/* Server Selector Cards */}
                <div
                  className={`mt-6 grid grid-cols-1 gap-2.5 ${
                    manifest.servers.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"
                  }`}
                >
                  {manifest.servers.map((srv) => {
                    const active = dataSource === "snapshot" && selectedServer === srv.serverId;
                    return (
                      <button
                        key={srv.serverId}
                        type="button"
                        onClick={() => {
                          setDataSource("snapshot");
                          setSelectedServer(srv.serverId);
                          setAlliance("");
                          setSelectedId(null);
                          setPageSize(100);
                        }}
                        className={`flex flex-col justify-between border px-3.5 py-2.5 text-left transition-all ${
                          active
                            ? "border-acid bg-[linear-gradient(180deg,rgba(200,16,46,0.22),rgba(20,11,10,0.95))] shadow-[0_0_20px_rgba(242,169,0,0.12)]"
                            : "border-line-strong bg-[#120b0a]/80 hover:border-blood hover:bg-[#1a0f0e]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-[13px] font-bold uppercase tracking-[0.1em] text-bone">
                            {srv.label}
                          </span>
                          <span
                            className={`rounded-sm px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                              active
                                ? "bg-acid font-bold text-[#1a0d08]"
                                : "border border-line text-ash"
                            }`}
                          >
                            {active ? "Active" : `${srv.sizeKB} KB`}
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between font-mono text-[11px] tabular-nums">
                          <span className={active ? "font-bold text-acid-300" : "text-zinc-300"}>
                            {srv.hqCount.toLocaleString()} HQs
                          </span>
                          <span className="text-[10px] text-ash">
                            {srv.allianceCount} alliances
                          </span>
                        </div>
                        <div className="mt-1 truncate font-mono text-[9.5px] text-ash">
                          Top: {srv.topAlliances.slice(0, 5).join(" · ")}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[9.5px] text-zinc-500">
                          <span>Captured {formatRelativeAge(srv.capturedAt, nowSec).label}</span>
                          {srv.delta ? (
                            <span className="text-acid-300/90">
                              +{srv.delta.newCount} new · {srv.delta.movedCount} moved ·{" "}
                              {srv.delta.leveledCount} lv+
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Hybrid Live Companion & Real-Time Spiral Hunt Panel */}
          {(showCompanion || connected) && (
            <section className="mt-6 border border-blood/50 bg-[#140a0a]/95 p-4 shadow-[0_0_28px_rgba(200,16,46,0.12)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Radar className="h-4 w-4 text-acid-300" />
                    <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.1em] text-bone">
                      Hybrid Live Companion · Real-Time Spiral Hunt
                    </h2>
                    <span
                      className={`rounded-sm px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] ${
                        connected
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {connected ? "Connected" : "Offline"}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-zinc-400">
                    Run <code className="text-acid-300">start_live_companion.bat</code> on your PC
                    (or expose it via <code className="text-acid-300">cloudflared tunnel</code>) and
                    paste the URL + Access Token below to hunt relocated bases live.
                  </p>
                </div>

                {connected && (
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-sm border border-line-strong bg-black/40 p-0.5 font-mono text-[10px]">
                      <button
                        type="button"
                        onClick={() => setDataSource("snapshot")}
                        className={`rounded-sm px-2.5 py-1 uppercase transition-colors ${
                          dataSource === "snapshot"
                            ? "bg-acid font-bold text-[#1a0d08]"
                            : "text-ash hover:text-bone"
                        }`}
                      >
                        Static Snapshot
                      </button>
                      <button
                        type="button"
                        onClick={() => setDataSource("live")}
                        className={`rounded-sm px-2.5 py-1 uppercase transition-colors ${
                          dataSource === "live"
                            ? "bg-emerald-400 font-bold text-[#071a10]"
                            : "text-ash hover:text-bone"
                        }`}
                      >
                        Live Local DB
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      className="inline-flex items-center gap-1 rounded-sm border border-line-strong px-2.5 py-1.5 font-mono text-[10px] uppercase text-ash hover:border-blood hover:text-bone"
                    >
                      <Unplug className="h-3 w-3" />
                      Disconnect
                    </button>
                  </div>
                )}
              </div>

              {/* Connection form */}
              {!connected ? (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_240px_auto]">
                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                      Companion Server URL
                    </span>
                    <input
                      type="url"
                      value={backendUrl}
                      onChange={(e) => setBackendUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8787 or https://xxx.trycloudflare.com"
                      className="mt-1 w-full rounded-sm border border-line-strong bg-black/50 px-3 py-2 font-mono text-[12px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                      Access Token
                    </span>
                    <input
                      type="password"
                      value={backendToken}
                      onChange={(e) => setBackendToken(e.target.value)}
                      placeholder="Paste token from terminal"
                      className="mt-1 w-full rounded-sm border border-line-strong bg-black/50 px-3 py-2 font-mono text-[12px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleConnect}
                      disabled={connecting}
                      className="inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-sm bg-acid-300 px-5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-[#1a0d08] transition-colors hover:bg-acid disabled:opacity-50 md:w-auto"
                    >
                      {connecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plug className="h-3.5 w-3.5" />
                      )}
                      {connecting ? "Connecting…" : "Connect"}
                    </button>
                  </div>
                </div>
              ) : (
                /* Connected: Live Spiral Hunt Controls */
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_110px_auto_auto]">
                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                        Target Player / Alliance / UID (Real-Time Spiral Scan)
                      </span>
                      <input
                        type="text"
                        value={huntQuery}
                        onChange={(e) => setHuntQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !huntStatus?.active) void handleStartHunt();
                        }}
                        placeholder="e.g., Rain357 or L0LZ"
                        className="mt-1 w-full rounded-sm border border-line-strong bg-black/50 px-3 py-2 text-[13px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                        Server (0=Home)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={huntServer}
                        onChange={(e) => setHuntServer(e.target.value)}
                        className="mt-1 w-full rounded-sm border border-line-strong bg-black/50 px-3 py-2 font-mono text-[13px] text-bone focus:border-acid focus:outline-none"
                      />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={handleStartHunt}
                        disabled={Boolean(huntStatus?.active)}
                        className="inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-sm bg-blood px-4 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-bone transition-colors hover:bg-blood/90 disabled:opacity-40"
                      >
                        <Radar className="h-3.5 w-3.5" />
                        Start Live Hunt
                      </button>
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={handleStopHunt}
                        disabled={!huntStatus?.active}
                        className="inline-flex h-[40px] w-full items-center justify-center gap-1.5 rounded-sm border border-line-strong bg-black/50 px-3.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-ash transition-colors hover:border-acid hover:text-bone disabled:opacity-35"
                      >
                        <Square className="h-3 w-3" />
                        Stop
                      </button>
                    </div>
                  </div>

                  {/* Live server quick selector when viewing Live Local DB */}
                  {dataSource === "live" && liveServers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 font-mono text-[11px]">
                      <span className="text-ash">Live Local DB:</span>
                      {liveServers.map((ls) => {
                        const isCur = selectedServer === ls.serverId;
                        return (
                          <button
                            key={`${ls.key}-${ls.file}`}
                            type="button"
                            onClick={() => {
                              setSelectedServer(ls.serverId);
                              void fetchLiveEntities(ls.serverId);
                            }}
                            className={`rounded-sm border px-2.5 py-1 transition-colors ${
                              isCur
                                ? "border-emerald-400 bg-emerald-950/60 text-emerald-300"
                                : "border-line bg-black/30 text-zinc-400 hover:text-bone"
                            }`}
                          >
                            S{ls.serverId} ({ls.hqCount.toLocaleString()} HQs)
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => void fetchLiveEntities(selectedServer)}
                        className="ml-auto inline-flex items-center gap-1 text-acid-300 hover:underline"
                      >
                        <RefreshCw className={`h-3 w-3 ${liveLoading ? "animate-spin" : ""}`} />
                        Refresh DB
                      </button>
                    </div>
                  )}

                  {/* Hunt Status & Progress Bar */}
                  {huntStatus && (
                    <div className="rounded-sm border border-line bg-black/40 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="flex items-center gap-2 text-bone">
                          {huntStatus.active && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-acid-300" />
                          )}
                          Stage: <strong className="uppercase text-acid-300">{huntStatus.stage}</strong>
                          {huntStatus.query ? ` · Query "${huntStatus.query}"` : ""}
                        </span>
                        <span className="text-ash">
                          Ring #{huntStatus.ring} · {huntStatus.done}/{huntStatus.total || "?"} pts ·{" "}
                          <strong className="text-emerald-300">{huntHits.length} hits</strong>
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div
                          className="h-full bg-gradient-to-r from-blood via-acid to-emerald-400 transition-all duration-300"
                          style={{ width: `${huntStatus.active ? Math.max(4, huntPct) : huntPct}%` }}
                        />
                      </div>
                      {huntStatus.err && (
                        <p className="mt-2 font-mono text-[11px] text-rose-400">{huntStatus.err}</p>
                      )}
                    </div>
                  )}

                  {/* Live Hunt Hits Table */}
                  {huntHits.length > 0 && (
                    <div className="overflow-x-auto border border-emerald-500/40 bg-emerald-950/15">
                      <table className="w-full text-left text-[12px]">
                        <thead className="border-b border-emerald-500/30 bg-black/40 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-300">
                          <tr>
                            <th className="px-3 py-2">Coords</th>
                            <th className="px-3 py-2">Player</th>
                            <th className="px-3 py-2">Alliance</th>
                            <th className="px-3 py-2">HQ Lv</th>
                            <th className="px-3 py-2">Shield</th>
                            <th className="px-3 py-2">Ring</th>
                            <th className="px-3 py-2">Match</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line font-mono text-[11.5px]">
                          {huntHits.map((h, i) => (
                            <tr key={`${h.x}-${h.y}-${i}`} className="hover:bg-white/[0.03]">
                              <td className="px-3 py-2">
                                <button
                                  type="button"
                                  onClick={() => void copyCoords(h.x, h.y, `hit-${i}`)}
                                  className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-acid-300"
                                >
                                  <MapPin className="h-3 w-3" />
                                  {h.x}:{h.y}
                                  {copiedKey === `hit-${i}` ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3 opacity-60" />
                                  )}
                                </button>
                              </td>
                              <td className="px-3 py-2 font-sans font-semibold text-bone">
                                {h.name || "—"}
                              </td>
                              <td className="px-3 py-2 text-acid-300">{h.alAbbr || "—"}</td>
                              <td className="px-3 py-2">{h.level}</td>
                              <td className="px-3 py-2 text-zinc-300">{h.shield}</td>
                              <td className="px-3 py-2 text-ash">#{h.ring}</td>
                              <td className="px-3 py-2 text-ash">{h.why}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {(connError || huntError) && (
                <div className="mt-3 flex items-center gap-2 rounded-sm border border-rose-500/40 bg-rose-950/30 px-3 py-2 font-mono text-[11px] text-rose-300">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span>{connError || huntError}</span>
                </div>
              )}
            </section>
          )}

          {/* KPI Strip */}
          <section className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="border border-line-strong bg-[#120b0a]/85 px-3.5 py-3">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ash">
                Server {selectedServer} HQs
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-bone">
                {summary.total.toLocaleString()}
              </div>
              <div className="font-mono text-[10px] text-ash">
                {dataSource === "live" ? "Live DB" : formatUtcShort(activeCapturedAt)}
              </div>
            </div>
            <div className="border border-line-strong bg-[#120b0a]/85 px-3.5 py-3">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ash">
                Unshielded
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-rose-400">
                {summary.unshielded.toLocaleString()}
              </div>
              <div className="font-mono text-[10px] text-ash">Open targets</div>
            </div>
            <div className="border border-line-strong bg-[#120b0a]/85 px-3.5 py-3">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ash">
                Shielded
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-sky-400">
                {summary.shielded.toLocaleString()}
              </div>
              <div className="font-mono text-[10px] text-ash">Active protection</div>
            </div>
            <div className="border border-line-strong bg-[#120b0a]/85 px-3.5 py-3">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ash">
                Dropped &lt; 24h
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-acid-300">
                {summary.dropped24.toLocaleString()}
              </div>
              <div className="font-mono text-[10px] text-ash">Recent unshielded</div>
            </div>
            <div className="col-span-2 border border-line-strong bg-[#120b0a]/85 px-3.5 py-3 sm:col-span-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ash">
                Matched View
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-acid">
                {results.length.toLocaleString()}
              </div>
              <div className="font-mono text-[10px] text-ash">Lv 30+: {summary.lv30}</div>
            </div>
          </section>

          {/* Latest Scan Delta Drawer (Relocations & Level-Ups) */}
          {dataSource === "snapshot" && activeDelta && (recentMoves.length > 0 || recentLevelUps.length > 0) && (
            <section className="mt-5 border border-line-strong bg-[#120b0a]/90 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <Activity className="h-4 w-4 text-acid-300" />
                  <span className="font-display text-[13px] font-bold uppercase tracking-[0.1em] text-bone">
                    Server {selectedServer} Latest Scan Delta
                  </span>
                  <span className="rounded-sm border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 text-emerald-300">
                    +{activeDelta.newCount} New
                  </span>
                  <span className="rounded-sm border border-acid/40 bg-acid/10 px-2 py-0.5 text-acid-300">
                    {activeDelta.movedCount} Relocated
                  </span>
                  <span className="rounded-sm border border-sky-500/40 bg-sky-950/30 px-2 py-0.5 text-sky-300">
                    {activeDelta.leveledCount} Level-Ups
                  </span>
                  <span className="text-[10px] text-ash">
                    vs {formatUtcShort(activeDelta.prevCapturedAt)} UTC
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChanges((v) => !v)}
                  className="rounded-sm border border-line-strong px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-acid-300 hover:border-acid"
                >
                  {showChanges ? "Hide Details" : "Inspect Moves & Upgrades"}
                </button>
              </div>

              {showChanges && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-line pt-3 lg:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-acid-300">
                      <MapPin className="h-3.5 w-3.5" />
                      Top Relocated Bases ({recentMoves.length})
                    </div>
                    <div className="max-h-60 overflow-y-auto border border-line bg-black/35">
                      <table className="w-full text-left font-mono text-[11px]">
                        <tbody className="divide-y divide-line">
                          {recentMoves.map((m, idx) => (
                            <tr key={`${m.n}-${m.tx}-${m.ty}-${idx}`} className="hover:bg-white/[0.03]">
                              <td className="px-2.5 py-1.5 font-sans font-medium text-bone">
                                {m.n || "—"} {m.a ? <span className="font-mono text-[10px] text-ash">[{m.a}]</span> : null}
                              </td>
                              <td className="px-2 py-1.5 text-ash">Lv.{m.l}</td>
                              <td className="whitespace-nowrap px-2.5 py-1.5 text-right">
                                <span className="text-zinc-500">
                                  {m.fx}:{m.fy}
                                </span>
                                <ArrowRight className="mx-1 inline h-3 w-3 text-acid" />
                                <button
                                  type="button"
                                  onClick={() => void copyCoords(m.tx, m.ty, `mv-${idx}`)}
                                  className="text-acid-300 hover:text-bone"
                                >
                                  {m.tx}:{m.ty}
                                  {copiedKey === `mv-${idx}` ? " ✓" : ""}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-sky-300">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Recent HQ Level-Ups ({recentLevelUps.length})
                    </div>
                    <div className="max-h-60 overflow-y-auto border border-line bg-black/35">
                      <table className="w-full text-left font-mono text-[11px]">
                        <tbody className="divide-y divide-line">
                          {recentLevelUps.map((u, idx) => (
                            <tr key={`${u.n}-${u.x}-${u.y}-${idx}`} className="hover:bg-white/[0.03]">
                              <td className="px-2.5 py-1.5 font-sans font-medium text-bone">
                                {u.n || "—"} {u.a ? <span className="font-mono text-[10px] text-ash">[{u.a}]</span> : null}
                              </td>
                              <td className="px-2 py-1.5 text-sky-300">
                                Lv.{u.fromLv} → Lv.{u.toLv}
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-1.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => void copyCoords(u.x, u.y, `lv-${idx}`)}
                                  className="text-acid-300 hover:text-bone"
                                >
                                  {u.x}:{u.y}
                                  {copiedKey === `lv-${idx}` ? " ✓" : ""}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Search, Filters & Tactical Workspace */}
          <section className="mt-7">
            <SectionHeading
              index="01"
              eyebrow="Tactical Intelligence"
              title={`Server ${selectedServer} Base Directory`}
              description="Fuzzy search supports player names, alliance tags, UIDs, coordinates (X,Y), and minor typos."
            />

            {/* Filter Toolbar */}
            <div className="mt-4 space-y-3 border border-line-strong bg-[#120b0a]/90 p-3.5 sm:p-4">
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[1fr_190px_130px]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ash" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPageSize(100);
                    }}
                    placeholder="Search player, alliance, UID, or X,Y (multi-word AND, typo-tolerant)…"
                    className="w-full rounded-sm border border-line-strong bg-black/50 py-2 pl-9 pr-3 text-[13px] text-bone placeholder:text-zinc-500 focus:border-acid focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Filter by alliance"
                  value={alliance}
                  onChange={(e) => {
                    setAlliance(e.target.value);
                    setPageSize(100);
                  }}
                  className="rounded-sm border border-line-strong bg-[#0e0808] px-3 py-2 font-mono text-[11.5px] text-bone focus:border-acid focus:outline-none"
                >
                  <option value="">All Alliances ({allianceOptions.length})</option>
                  {allianceOptions.map(([tag, cnt]) => (
                    <option key={tag} value={tag}>
                      [{tag}] · {cnt}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Minimum HQ level"
                  value={minLevel}
                  onChange={(e) => {
                    setMinLevel(Number(e.target.value));
                    setPageSize(100);
                  }}
                  className="rounded-sm border border-line-strong bg-[#0e0808] px-3 py-2 font-mono text-[11.5px] text-bone focus:border-acid focus:outline-none"
                >
                  {LEVEL_OPTIONS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv === 0 ? "Any HQ Lv" : `HQ Lv ${lv}+`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {FILTER_OPTIONS.map((opt) => {
                  const active = kind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setKind(opt.id);
                        setPageSize(100);
                      }}
                      className={`rounded-sm border px-2.5 py-1 font-display text-[10.5px] font-bold uppercase tracking-[0.09em] transition-colors ${
                        active
                          ? "border-acid bg-acid text-[#1a0d08]"
                          : "border-line bg-black/35 text-zinc-400 hover:border-line-strong hover:text-bone"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}

                {kind === "farm" && (
                  <div className="ml-auto flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="text-ash">Center:</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={centerX}
                      onChange={(e) => setCenterX(e.target.value)}
                      aria-label="Center X"
                      className="w-16 rounded-sm border border-line-strong bg-black/60 px-2 py-1 text-bone focus:border-acid focus:outline-none"
                    />
                    <span className="text-ash">,</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={centerY}
                      onChange={(e) => setCenterY(e.target.value)}
                      aria-label="Center Y"
                      className="w-16 rounded-sm border border-line-strong bg-black/60 px-2 py-1 text-bone focus:border-acid focus:outline-none"
                    />
                    <span className="text-ash">Radius:</span>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={radius}
                      onChange={(e) => setRadius(e.target.value)}
                      aria-label="Radius"
                      className="w-16 rounded-sm border border-line-strong bg-black/60 px-2 py-1 text-bone focus:border-acid focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 2-Column Workspace: Interactive Radar + Base Table */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
              {/* Left: 1000x1000 Sector Radar */}
              <div className="border border-line-strong bg-[#0d0707]/95 p-3.5">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
                  <span>Warzone Radar (0–999)</span>
                  <span>Plotting {radarDots.length}</span>
                </div>
                <div className="mt-2.5 aspect-square w-full overflow-hidden border border-line bg-[#080404]">
                  <svg
                    viewBox="0 0 1000 1000"
                    className="h-full w-full select-none"
                    role="img"
                    aria-label="Warzone 1000 by 1000 HQ scatter map"
                  >
                    {/* Grid lines */}
                    {[200, 400, 600, 800].map((v) => (
                      <g key={v} stroke="rgba(255,255,255,0.06)" strokeWidth="2">
                        <line x1={v} y1={0} x2={v} y2={1000} />
                        <line x1={0} y1={v} x2={1000} y2={v} />
                      </g>
                    ))}
                    {/* Capital center marker */}
                    <rect
                      x={475}
                      y={475}
                      width={50}
                      height={50}
                      fill="rgba(242,169,0,0.08)"
                      stroke="rgba(242,169,0,0.35)"
                      strokeWidth="2"
                    />
                    {/* Farm search radius circle */}
                    {kind === "farm" && !Number.isNaN(parsedCx) && !Number.isNaN(parsedCy) && (
                      <circle
                        cx={parsedCx}
                        cy={parsedCy}
                        r={parsedR}
                        fill="rgba(200,16,46,0.10)"
                        stroke="#ffcf5c"
                        strokeDasharray="10 8"
                        strokeWidth="3"
                      />
                    )}
                    {/* Base dots */}
                    {radarDots.map(({ item }) => {
                      const isSel = item.id === selectedId;
                      const shielded = item.p > nowSec;
                      return (
                        <circle
                          key={item.id}
                          cx={item.x}
                          cy={item.y}
                          r={isSel ? 12 : item.l >= 28 ? 6 : 4.5}
                          fill={isSel ? "#ffcf5c" : shielded ? "#38bdf8" : "#f04a5a"}
                          fillOpacity={isSel ? 1 : 0.78}
                          stroke={isSel ? "#ffffff" : "none"}
                          strokeWidth={isSel ? 4 : 0}
                          className="cursor-pointer"
                          onClick={() => setSelectedId(item.id)}
                        >
                          <title>
                            {item.n} [{item.a || "-"}] Lv.{item.l} ({item.x}:{item.y})
                          </title>
                        </circle>
                      );
                    })}
                    {/* Live hunt hits overlay */}
                    {huntHits.map((h, i) => (
                      <g key={`radar-hit-${i}`}>
                        <circle
                          cx={h.x}
                          cy={h.y}
                          r={18}
                          fill="none"
                          stroke="#22c55e"
                          strokeWidth="4"
                        />
                        <circle cx={h.x} cy={h.y} r={7} fill="#22c55e" />
                      </g>
                    ))}
                  </svg>
                </div>

                {/* Radar legend */}
                <div className="mt-2.5 flex flex-wrap items-center gap-3 font-mono text-[10px] text-ash">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#f04a5a]" /> Unshielded
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#38bdf8]" /> Shielded
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#22c55e]" /> Live Hunt Hit
                  </span>
                </div>

                {/* Selected Base Inspector */}
                {selectedRecord ? (
                  <div className="mt-3 border border-acid/50 bg-[#1a100c] p-3 text-[12px]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-[14px] font-bold text-bone">
                          {selectedRecord.n || "Unnamed HQ"}
                        </div>
                        <div className="font-mono text-[11px] text-acid-300">
                          {selectedRecord.a ? `[${selectedRecord.a}] · ` : ""}HQ Lv.
                          {selectedRecord.l}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyCoords(selectedRecord.x, selectedRecord.y, "inspector")
                        }
                        className="inline-flex items-center gap-1 rounded-sm bg-acid px-2 py-1 font-mono text-[10.5px] font-bold text-[#1a0d08]"
                      >
                        {selectedRecord.x}:{selectedRecord.y}
                        {copiedKey === "inspector" ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                    <div className="mt-2 space-y-0.5 font-mono text-[10.5px] text-ash">
                      <div>Shield: {classifyShield(selectedRecord.p, nowSec).label}</div>
                      <div>UID: {selectedRecord.o || "—"}</div>
                      <div>Last Seen: {formatUtcShort(selectedRecord.s)} UTC</div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 font-mono text-[10.5px] text-zinc-500">
                    Click any dot on the radar or row in the table to inspect coordinates.
                  </p>
                )}
              </div>

              {/* Right: Results Table */}
              <div className="flex flex-col border border-line-strong bg-[#120b0a]/90">
                {loadingSnap || liveLoading ? (
                  <div className="flex flex-1 items-center justify-center gap-2 py-20 font-mono text-[12px] text-ash">
                    <Loader2 className="h-4 w-4 animate-spin text-acid-300" />
                    Loading Server {selectedServer} base records…
                  </div>
                ) : snapError ? (
                  <div className="py-16 text-center font-mono text-[12px] text-rose-400">
                    Failed to load snapshot: {snapError}
                  </div>
                ) : visibleResults.length === 0 ? (
                  <div className="py-16 text-center font-mono text-[12px] text-ash">
                    No bases matched the current search and filter criteria.
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[12.5px]">
                        <thead className="border-b border-line-strong bg-black/45 font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                          <tr>
                            <th className="px-3 py-2.5">Coords</th>
                            <th className="px-3 py-2.5">Player</th>
                            <th className="px-3 py-2.5">Alliance</th>
                            <th className="px-3 py-2.5 text-right">HQ Lv</th>
                            <th className="px-3 py-2.5">Shield</th>
                            {kind === "farm" && <th className="px-3 py-2.5 text-right">Dist</th>}
                            <th className="hidden px-3 py-2.5 md:table-cell">Last Seen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {visibleResults.map(({ item, distance }) => {
                            const sh = classifyShield(item.p, nowSec);
                            const active = item.id === selectedId;
                            return (
                              <tr
                                key={item.id}
                                onClick={() => setSelectedId(item.id)}
                                className={`cursor-pointer transition-colors ${
                                  active
                                    ? "bg-acid/15"
                                    : "hover:bg-white/[0.03]"
                                }`}
                              >
                                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px]">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void copyCoords(item.x, item.y, `row-${item.id}`);
                                    }}
                                    className="inline-flex items-center gap-1 text-acid-300 hover:text-bone"
                                    title="Copy coordinates"
                                  >
                                    {item.x}:{item.y}
                                    {copiedKey === `row-${item.id}` ? (
                                      <Check className="h-3 w-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3 w-3 opacity-50" />
                                    )}
                                  </button>
                                </td>
                                <td className="px-3 py-2 font-medium text-bone">
                                  {item.n || <span className="text-zinc-500">—</span>}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] text-zinc-300">
                                  {item.a ? `[${item.a}]` : "—"}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-200">
                                  {item.l}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                                  {sh.state === "shielded" ? (
                                    <span className="inline-flex items-center gap-1 text-sky-400">
                                      <Shield className="h-3 w-3" />
                                      {sh.label}
                                    </span>
                                  ) : sh.state === "expired24" ? (
                                    <span className="inline-flex items-center gap-1 text-acid-300">
                                      <ShieldOff className="h-3 w-3" />
                                      {sh.label}
                                    </span>
                                  ) : (
                                    <span className="text-rose-400/90">No Shield</span>
                                  )}
                                </td>
                                {kind === "farm" && (
                                  <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums text-ash">
                                    {distance !== null ? distance.toFixed(1) : "—"}
                                  </td>
                                )}
                                <td className="hidden whitespace-nowrap px-3 py-2 font-mono text-[10.5px] text-ash md:table-cell">
                                  {formatUtcShort(item.s)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {results.length > pageSize && (
                      <div className="flex items-center justify-between border-t border-line bg-black/30 px-4 py-2.5 font-mono text-[11px]">
                        <span className="text-ash">
                          Showing {visibleResults.length.toLocaleString()} of{" "}
                          {results.length.toLocaleString()} bases
                        </span>
                        <button
                          type="button"
                          onClick={() => setPageSize((n) => n + 150)}
                          className="rounded-sm border border-line-strong px-3 py-1 uppercase text-acid-300 hover:border-acid"
                        >
                          Load More (+150)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        </main>
        <ReportFooter />
      </div>
    </div>
  );
}

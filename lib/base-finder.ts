import baseSnapshotsRaw from "./data/base-snapshots.json";

export interface BaseRecord {
  id: number;
  u: number;
  x: number;
  y: number;
  n: string;
  a: string;
  l: number;
  o: string;
  p: number; // protectEndTime (unix seconds)
  s: number; // lastSeen (unix seconds)
}

export interface BaseDeltaSummary {
  prevCapturedAt: number;
  newCount: number;
  movedCount: number;
  leveledCount: number;
  goneCount: number;
}

export interface BaseMoveEvent {
  n: string;
  a: string;
  l: number;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
}

export interface BaseLevelEvent {
  n: string;
  a: string;
  fromLv: number;
  toLv: number;
  x: number;
  y: number;
}

export interface BaseSnapshotMeta {
  serverId: number;
  label: string;
  file: string;
  hqCount: number;
  allianceCount: number;
  topAlliances: string[];
  capturedAt: number;
  capturedLabel: string;
  sizeKB: number;
  delta?: BaseDeltaSummary;
}

export interface BaseSnapshotsManifest {
  generated: string;
  generatedAt?: number;
  scheduleLabel?: string;
  servers: BaseSnapshotMeta[];
}

export interface BaseSnapshotPayload {
  serverId: number;
  capturedAt: number;
  capturedLabel: string;
  hqCount: number;
  items: BaseRecord[];
  delta?: BaseDeltaSummary;
  recentMoves?: BaseMoveEvent[];
  recentLevelUps?: BaseLevelEvent[];
}

export type BaseFilterKind =
  | "all"
  | "unshielded"
  | "shield"
  | "shield24"
  | "shield-expired"
  | "farm";

export interface BaseSearchResult {
  item: BaseRecord;
  score: number;
  why: string;
  distance: number | null;
}

export interface HuntStatus {
  active: boolean;
  mode: string;
  query: string;
  server: number;
  stage: string;
  done: number;
  total: number;
  ring: number;
  hits: number;
  err: string;
  startedAt: number;
  logs: string[];
}

export interface HuntHit {
  ring: number;
  x: number;
  y: number;
  name: string;
  alAbbr: string;
  level: number;
  ownerUid: string;
  shield: string;
  why: string;
  foundAt: number;
}

export interface LiveServerInfo {
  serverId: number;
  key: number;
  file: string;
  hqCount: number;
  lastSeen: number;
}

export function getBaseSnapshotsManifest(): BaseSnapshotsManifest {
  return baseSnapshotsRaw as BaseSnapshotsManifest;
}

function norm(s: string): string {
  return s.trim().toLowerCase();
}

function levenshtein(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = new Array<number>(b.length + 1);
  const cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = cur[j]!;
  }
  return prev[b.length]!;
}

function subsequenceGaps(term: string, text: string): number {
  let gaps = 0;
  let j = 0;
  for (let i = 0; i < term.length; i += 1) {
    let found = false;
    while (j < text.length) {
      if (text[j] === term[i]) {
        found = true;
        j += 1;
        break;
      }
      gaps += 1;
      j += 1;
    }
    if (!found) return -1;
  }
  return gaps;
}

function matchField(term: string, value: string, weight: number): { score: number; mode: string } {
  const v = norm(value);
  if (!v || !term) return { score: 0, mode: "" };
  const idx = v.indexOf(term);
  if (idx >= 0) {
    return { score: idx === 0 ? Math.floor((weight * 3) / 2) : weight, mode: "exact" };
  }
  if (term.length >= 3 && v.length <= 40) {
    const gaps = subsequenceGaps(term, v);
    if (gaps >= 0 && gaps <= 4) {
      return {
        score: Math.floor(weight / 2) + Math.floor((weight * 4) / (gaps + 4)),
        mode: "fuzzy",
      };
    }
  }
  if (term.length >= 3 && Math.abs(v.length - term.length) <= 3 && v.length <= 32) {
    const d = levenshtein(term, v, 2);
    if (d <= 2) {
      return { score: Math.floor(weight / (d + 2)), mode: "typo" };
    }
  }
  return { score: 0, mode: "" };
}

export interface ShieldStatus {
  state: "shielded" | "expired24" | "none";
  label: string;
}

export function classifyShield(protectEndTime: number, nowSec: number): ShieldStatus {
  if (!protectEndTime || protectEndTime <= 0) {
    return { state: "none", label: "No Shield" };
  }
  const diff = protectEndTime - nowSec;
  if (diff > 0) {
    const hrs = Math.floor(diff / 3600);
    const mins = Math.floor((diff % 3600) / 60);
    if (hrs >= 24) {
      const days = Math.floor(hrs / 24);
      const remH = hrs % 24;
      return { state: "shielded", label: `${days}d ${remH}h left` };
    }
    return { state: "shielded", label: `${hrs}h ${mins}m left` };
  }
  const ago = -diff;
  if (ago <= 86400) {
    const hrs = Math.floor(ago / 3600);
    const mins = Math.floor((ago % 3600) / 60);
    return {
      state: "expired24",
      label: hrs > 0 ? `Dropped ${hrs}h ${mins}m ago` : `Dropped ${mins}m ago`,
    };
  }
  return { state: "none", label: "No Shield" };
}

export interface FilterBasesOptions {
  query?: string;
  kind?: BaseFilterKind;
  alliance?: string;
  minLevel?: number;
  centerX?: number | null;
  centerY?: number | null;
  radius?: number;
  nowSec?: number;
}

export function searchAndFilterBases(
  items: BaseRecord[],
  opts: FilterBasesOptions = {},
): BaseSearchResult[] {
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const kind = opts.kind ?? "all";
  const allianceFilter = (opts.alliance ?? "").trim().toLowerCase();
  const minLevel = opts.minLevel ?? 0;
  const cx = opts.centerX ?? null;
  const cy = opts.centerY ?? null;
  const radius = opts.radius ?? 100;
  const terms = norm(opts.query ?? "")
    .split(/\s+/)
    .filter(Boolean);

  const out: BaseSearchResult[] = [];
  for (const item of items) {
    if (minLevel > 0 && item.l < minLevel) continue;
    if (allianceFilter && item.a.toLowerCase() !== allianceFilter) continue;

    if (kind === "unshielded" && item.p > nowSec) continue;
    if (kind === "shield" && item.p <= nowSec) continue;
    if (kind === "shield24") {
      if (item.p <= 0 || (item.p <= nowSec && nowSec - item.p > 86400)) continue;
    }
    if (kind === "shield-expired") {
      if (item.p <= 0 || item.p > nowSec || nowSec - item.p > 86400) continue;
    }

    let distance: number | null = null;
    if (cx !== null && cy !== null && !Number.isNaN(cx) && !Number.isNaN(cy)) {
      distance = Math.hypot(item.x - cx, item.y - cy);
      if (kind === "farm") {
        if (item.p > nowSec || distance > radius) continue;
      }
    } else if (kind === "farm") {
      if (item.p > nowSec) continue;
    }

    let score = 0;
    let why = "";
    if (terms.length > 0) {
      const coordStr = `${item.x},${item.y}`;
      const coordColon = `${item.x}:${item.y}`;
      let ok = true;
      for (const term of terms) {
        const candidates = [
          { field: "Name", ...matchField(term, item.n, 100) },
          { field: "Alliance", ...matchField(term, item.a, 85) },
          { field: "UID", ...matchField(term, item.o, 70) },
          { field: "Coords", ...matchField(term, coordStr, 40) },
          { field: "Coords", ...matchField(term, coordColon, 40) },
        ];
        candidates.sort((a, b) => b.score - a.score);
        const top = candidates[0]!;
        if (top.score === 0) {
          ok = false;
          break;
        }
        score += top.score;
        if (!why) why = `${top.field} (${top.mode})`;
      }
      if (!ok) continue;
    }

    out.push({ item, score, why, distance });
  }

  out.sort((a, b) => {
    if (terms.length > 0 && a.score !== b.score) return b.score - a.score;
    if (kind === "farm" && a.distance !== null && b.distance !== null && a.distance !== b.distance) {
      return a.distance - b.distance;
    }
    if (kind === "shield-expired" && a.item.p !== b.item.p) {
      return b.item.p - a.item.p;
    }
    if (a.item.l !== b.item.l) return b.item.l - a.item.l;
    return a.item.n.localeCompare(b.item.n);
  });

  return out;
}

export function formatUtcShort(unixSec: number): string {
  if (!unixSec || unixSec <= 0) return "—";
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export interface FreshnessInfo {
  label: string;
  level: "fresh" | "aging" | "stale";
}

export function formatRelativeAge(unixSec: number, nowSec: number): FreshnessInfo {
  if (!unixSec || unixSec <= 0) return { label: "Unknown", level: "stale" };
  const diff = Math.max(0, nowSec - unixSec);
  const mins = Math.floor(diff / 60);
  const hrs = Math.floor(diff / 3600);
  const days = Math.floor(hrs / 24);
  const level: FreshnessInfo["level"] =
    hrs < 14 ? "fresh" : hrs < 36 ? "aging" : "stale";
  if (mins < 2) return { label: "Just now", level };
  if (mins < 60) return { label: `${mins}m ago`, level };
  if (hrs < 48) return { label: `${hrs}h ${mins % 60}m ago`, level };
  return { label: `${days}d ${hrs % 24}h ago`, level };
}

export function buildBasesCsv(
  results: BaseSearchResult[],
  serverId: number,
  nowSec: number,
): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    "Server",
    "X",
    "Y",
    "Player",
    "Alliance",
    "HQ Level",
    "Shield Status",
    "Owner UID",
    "Last Seen (UTC)",
  ];
  const lines = [header.join(",")];
  for (const { item } of results) {
    const shield = classifyShield(item.p, nowSec).label;
    lines.push(
      [
        serverId,
        item.x,
        item.y,
        item.n,
        item.a,
        item.l,
        shield,
        item.o,
        formatUtcShort(item.s),
      ]
        .map(esc)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

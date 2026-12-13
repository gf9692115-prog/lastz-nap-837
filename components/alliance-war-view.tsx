"use client";

import { useMemo, useState } from "react";
import { BarChart3, Calendar, Download, History, Radio, Search } from "lucide-react";

import {
  canonicalMemberKey,
  computeDailyStats,
  formatCompactScore,
  formatScore,
  getAllianceWeeksData,
  getMemberHistory,
} from "@/lib/report-data";

import { ReportBackgroundEffects, ReportFooter } from "./report-shell";
import { SectionHeading } from "./section-heading";
import { SiteHeader } from "./site-header";

const PALETTE = [
  "#ffcf5c",
  "#f04a5a",
  "#5fd0a8",
  "#67c7e8",
  "#f59e0b",
  "#c084fc",
  "#fb7185",
  "#38bdf8",
  "#a3e635",
  "#f97316",
];

type SortKey = "rank" | "name" | "total" | "delta" | `d${number}`;

function heatStyle(rank: number): { bg: string; fg: string } {
  if (rank <= 5) return { bg: "rgba(242,169,0,0.22)", fg: "#ffcf5c" };
  if (rank <= 15) return { bg: "rgba(200,16,46,0.20)", fg: "#ffd4c8" };
  if (rank <= 35) return { bg: "rgba(255,255,255,0.05)", fg: "#ece3d4" };
  return { bg: "transparent", fg: "#a08d80" };
}

export function AllianceWarView() {
  const payload = useMemo(() => getAllianceWeeksData(), []);
  const latestIdx = payload.weeks.length - 1;
  const [weekIdx, setWeekIdx] = useState(latestIdx);
  const [compareIdx, setCompareIdx] = useState<number>(Math.max(0, latestIdx - 1));
  const [tableMode, setTableMode] = useState<"rank" | "score" | "both">("rank");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [pinned, setPinned] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [historyMember, setHistoryMember] = useState<string>(
    payload.weeks[latestIdx]?.rows[0]?.name ?? "",
  );

  const week = payload.weeks[weekIdx] ?? payload.weeks[0];
  const compareWeek =
    compareIdx >= 0 && compareIdx < payload.weeks.length && compareIdx !== weekIdx
      ? payload.weeks[compareIdx]
      : null;
  const days = payload.days;

  // All weeks archive summary
  const archiveSummary = useMemo(
    () =>
      payload.weeks.map((wk, idx) => {
        const dayTotals = days.map((_, dIdx) =>
          wk.rows.reduce((s, r) => s + (r.scores[dIdx] ?? 0), 0),
        );
        const total = wk.rows.reduce((s, r) => s + r.total, 0);
        return {
          idx,
          id: wk.id,
          label: wk.label,
          range: wk.range,
          captured: wk.captured,
          members: wk.rows.length,
          dayTotals,
          total,
          topScorer: wk.rows[0]?.name ?? "—",
          topScore: wk.rows[0]?.total ?? 0,
        };
      }),
    [payload.weeks, days],
  );

  // Deduplicated alphabetical member list across all historical weeks for lookup
  const allMemberNames = useMemo(() => {
    const map = new Map<string, string>();
    // Prefer latest week's canonical display name
    for (const wk of [...payload.weeks].reverse()) {
      for (const r of wk.rows) {
        const key = canonicalMemberKey(r.name);
        if (!map.has(key)) map.set(key, r.name);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [payload.weeks]);

  const memberHistory = useMemo(
    () => (historyMember ? getMemberHistory(payload, historyMember) : []),
    [payload, historyMember],
  );

  const stats = useMemo(() => computeDailyStats(week, days), [week, days]);
  const weekStat = stats[stats.length - 1];
  const dayStats = stats.slice(0, days.length);
  const bestDay = useMemo(
    () => dayStats.reduce((best, cur) => (cur.total > best.total ? cur : best), dayStats[0]),
    [dayStats],
  );
  const topPlayer = week.rows[0];

  const compareWeekTotal = useMemo(
    () => (compareWeek ? compareWeek.rows.reduce((s, r) => s + r.total, 0) : null),
    [compareWeek],
  );

  // Cross-week comparison using canonical member matching
  const wowChanges = useMemo(() => {
    if (!compareWeek) return [];
    const cmpMap = new Map(compareWeek.rows.map((r) => [canonicalMemberKey(r.name), r]));
    return week.rows
      .map((r) => {
        const p = cmpMap.get(canonicalMemberKey(r.name));
        if (!p) return null;
        return {
          name: r.name,
          rank: r.rank,
          prevRank: p.rank,
          deltaRank: p.rank - r.rank,
          total: r.total,
          prevTotal: p.total,
          deltaTotal: r.total - p.total,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [week, compareWeek]);

  // Mon -> Sat movers within selected week
  const intraMovers = useMemo(() => {
    const items = week.rows.map((r) => ({
      name: r.name,
      from: r.ranks[0] ?? r.rank,
      to: r.ranks[5] ?? r.rank,
      delta: (r.ranks[0] ?? r.rank) - (r.ranks[5] ?? r.rank),
    }));
    return {
      climbers: items.slice().sort((a, b) => b.delta - a.delta).slice(0, 6),
      fallers: items.slice().sort((a, b) => a.delta - b.delta).slice(0, 6),
    };
  }, [week]);

  // Bump chart featured rows (pinned members, or default top 10)
  const bumpRows = useMemo(() => {
    if (pinned.length > 0) {
      const set = new Set(pinned);
      const picked = week.rows.filter((r) => set.has(r.name));
      if (picked.length > 0) return picked;
    }
    return week.rows.slice(0, 10);
  }, [week, pinned]);

  const colorMap = useMemo(() => {
    const map = new Map<string, string>();
    bumpRows.forEach((r, i) => map.set(r.name, PALETTE[i % PALETTE.length]));
    return map;
  }, [bumpRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = week.rows.filter((r) => !q || r.name.toLowerCase().includes(q));
    list.sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name) * sortDir;
      if (sortKey === "rank") return (a.rank - b.rank) * sortDir;
      if (sortKey === "total") return (a.total - b.total) * sortDir;
      if (sortKey === "delta") {
        const da = (a.ranks[0] ?? a.rank) - (a.ranks[5] ?? a.rank);
        const db = (b.ranks[0] ?? b.rank) - (b.ranks[5] ?? b.rank);
        return (da - db) * sortDir;
      }
      const dIdx = Number(sortKey.slice(1));
      const va = tableMode === "score" ? (a.scores[dIdx] ?? 0) : (a.ranks[dIdx] ?? 999);
      const vb = tableMode === "score" ? (b.scores[dIdx] ?? 0) : (b.ranks[dIdx] ?? 999);
      return (va - vb) * sortDir;
    });
    return list;
  }, [week, query, sortKey, sortDir, tableMode]);

  const selectWeek = (idx: number) => {
    setWeekIdx(idx);
    setPinned([]);
    if (compareIdx === idx) {
      setCompareIdx(idx > 0 ? idx - 1 : -1);
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(key === "total" || key === "delta" ? -1 : 1);
    }
  };

  const togglePin = (name: string) => {
    setPinned((cur) =>
      cur.includes(name) ? cur.filter((x) => x !== name) : [...cur.slice(-9), name],
    );
  };

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
  const maxDayTotal = Math.max(...dayStats.map((d) => d.total), 1);
  const maxArchiveTotal = Math.max(...archiveSummary.map((a) => a.total), 1);
  const maxBumpRank = Math.max(
    12,
    ...bumpRows.flatMap((r) => r.ranks.map((rk) => rk || 1)),
  );

  return (
    <div id="top" className="relative min-h-screen overflow-x-clip bg-transparent text-zinc-200">
      <ReportBackgroundEffects />
      <div className="relative z-10">
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-[1180px] px-4 pb-6 sm:px-6 lg:px-8">
          {/* Hero */}
          <section className="relative pt-4 sm:pt-6">
            <div className="hero-shell px-4 pb-8 pt-4 sm:px-7 sm:pb-10 sm:pt-5">
              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="stamp">
                    <Radio className="h-3 w-3" />
                    Server 837
                  </span>
                  <span className="stamp stamp-gold">[L0LZ] Lazt of Uz</span>
                  <span className="stamp">
                    <History className="h-3 w-3" />
                    {payload.weeks.length} Weeks Archived
                  </span>
                  <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.18em] text-[#9c6a62] sm:inline">
                    Viewing: {week.label} · {week.range}
                  </span>
                </div>

                <div className="mt-5 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
                  <div className="flex items-center gap-4 sm:gap-6">
                    <div
                      aria-hidden="true"
                      className="relative flex h-[74px] w-[66px] shrink-0 items-center justify-center sm:h-[88px] sm:w-[78px]"
                    >
                      <div
                        className="absolute inset-0 bg-gradient-to-b from-[#3a0f18] via-[#210a0e] to-[#120708] shadow-[0_0_38px_rgba(200,16,46,.34)]"
                        style={{
                          clipPath: "polygon(50% 0,100% 13%,100% 68%,50% 100%,0 68%,0 13%)",
                        }}
                      />
                      <div
                        className="absolute inset-[4px] border border-acid/30 bg-[#0f0707]"
                        style={{
                          clipPath: "polygon(50% 0,100% 13%,100% 68%,50% 100%,0 68%,0 13%)",
                        }}
                      />
                      <BarChart3 className="relative h-8 w-8 text-acid-300 sm:h-9 sm:w-9" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#c08078]">
                        Alliance Daily Score & Historical Archive
                      </div>
                      <h1 className="hero-title-metal mt-1 font-decor text-[clamp(2.1rem,6.5vw,4.3rem)] uppercase leading-[0.9] tracking-[0.01em]">
                        ALLIANCE WAR REPORT
                      </h1>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
                        <span className="text-acid-300">
                          {week.label} ({week.range})
                        </span>
                        <span className="text-blood-300">/</span>
                        <span>{week.rows.length} members</span>
                        <span className="text-blood-300">/</span>
                        <span>Captured {week.captured}</span>
                      </div>
                    </div>
                  </div>

                  {/* Downloads + Compare Selector */}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#120b0a] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ash">
                      Compare vs
                      <select
                        aria-label="Compare against past week"
                        value={compareIdx}
                        onChange={(e) => setCompareIdx(Number(e.target.value))}
                        className="bg-transparent font-sans text-[11.5px] font-semibold text-acid-300 focus:outline-none"
                      >
                        <option value={-1} className="bg-[#120b0a] text-bone">
                          None
                        </option>
                        {payload.weeks.map((wk, idx) =>
                          idx === weekIdx ? null : (
                            <option key={wk.id} value={idx} className="bg-[#120b0a] text-bone">
                              {wk.label} ({wk.range})
                            </option>
                          ),
                        )}
                      </select>
                    </label>

                    <a
                      href={`${basePath}/downloads/LastZ_Alliance_Daily_Scores.xlsx`}
                      download
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-acid-300 transition-colors hover:border-acid"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Excel (All Weeks)
                    </a>
                    <a
                      href={`${basePath}/downloads/LastZ_Alliance_${week.id}.csv`}
                      download
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-ash transition-colors hover:border-acid hover:text-bone"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      CSV ({week.label})
                    </a>
                  </div>
                </div>

                {/* Prominent Past Weeks Archive Switcher Cards */}
                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {archiveSummary.map((wk) => {
                    const active = wk.idx === weekIdx;
                    const isLatest = wk.idx === latestIdx;
                    return (
                      <button
                        key={wk.id}
                        type="button"
                        onClick={() => selectWeek(wk.idx)}
                        className={`group flex flex-col justify-between border px-3.5 py-2.5 text-left transition-all ${
                          active
                            ? "border-acid bg-[linear-gradient(180deg,rgba(200,16,46,0.22),rgba(20,11,10,0.95))] shadow-[0_0_20px_rgba(242,169,0,0.12)]"
                            : "border-line-strong bg-[#120b0a]/80 hover:border-blood hover:bg-[#1a0f0e]"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-display text-[13px] font-bold uppercase tracking-[0.1em] text-bone">
                            <Calendar
                              className={`h-3.5 w-3.5 ${active ? "text-acid-300" : "text-ash"}`}
                              aria-hidden="true"
                            />
                            {wk.label}
                          </span>
                          <span
                            className={`rounded-sm px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                              active
                                ? "bg-acid text-[#1a0d08] font-bold"
                                : isLatest
                                  ? "border border-blood/60 text-blood-300"
                                  : "border border-line text-ash"
                            }`}
                          >
                            {active ? "Viewing" : isLatest ? "Latest" : "Archive"}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-ash">{wk.range}</div>
                        <div className="mt-1.5 flex items-baseline justify-between font-mono text-[11px] tabular-nums">
                          <span className={active ? "font-bold text-acid-300" : "text-zinc-300"}>
                            {formatCompactScore(wk.total)} pts
                          </span>
                          <span className="text-[10px] text-zinc-500">{wk.members} members</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* KPI Grid */}
                <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      {week.label} Total
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[28px] leading-none tabular-nums">
                      {formatCompactScore(weekStat.total)}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      {formatScore(weekStat.total)} pts
                      {compareWeekTotal !== null && compareWeek ? (
                        <span
                          className={
                            weekStat.total >= compareWeekTotal
                              ? " ml-1.5 text-[#5fd0a8]"
                              : " ml-1.5 text-[#ff6b6b]"
                          }
                        >
                          ({weekStat.total >= compareWeekTotal ? "+" : ""}
                          {(((weekStat.total - compareWeekTotal) / compareWeekTotal) * 100).toFixed(1)}% vs{" "}
                          {compareWeek.label})
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Top Scorer
                    </div>
                    <div className="kpi-value mt-1.5 truncate font-decor text-[28px] leading-none">
                      {topPlayer?.name ?? "—"}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      {topPlayer ? `${formatScore(topPlayer.total)} pts` : "—"}
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Peak Day
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[28px] leading-none">
                      {bestDay.label}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      {formatCompactScore(bestDay.total)} pts ({((bestDay.total / weekStat.total) * 100).toFixed(1)}%)
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Mean / Median
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[26px] leading-none tabular-nums">
                      {formatCompactScore(weekStat.mean)}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      Median {formatCompactScore(weekStat.median)} · Ratio {(weekStat.medianRatio * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 01: Past Weeks Archive & Member History */}
          <section id="archive" className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="01"
              eyebrow="Historical Ledger"
              title="Past Weeks Archive & Member History"
              description="All archived weeks (Week 1 to latest) are preserved side-by-side. Switch any week above or inspect a single member's performance across every week."
            />

            {/* Multi-week summary table */}
            <div className="mt-5 overflow-x-auto border border-line bg-[#0f0908]">
              <table className="min-w-[780px] w-full border-collapse text-[12px] tabular-nums">
                <thead className="bg-[#1b100f] text-[10px] uppercase tracking-[0.12em] text-[#c58f84]">
                  <tr className="border-b-2 border-blood">
                    <th className="px-3 py-2.5 text-left">Week</th>
                    <th className="px-3 py-2.5 text-left">Date Range</th>
                    <th className="px-2.5 py-2.5 text-right">Members</th>
                    {days.map((d, i) => (
                      <th key={d} className={`px-2 py-2.5 text-right ${i === 5 ? "text-acid-300" : ""}`}>
                        {d}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {archiveSummary.map((wk) => {
                    const active = wk.idx === weekIdx;
                    return (
                      <tr
                        key={wk.id}
                        className={`border-b border-[#261715] transition-colors ${
                          active
                            ? "bg-acid/[0.08] shadow-[inset_3px_0_0_#f2a900]"
                            : "odd:bg-white/[0.012] hover:bg-blood/10"
                        }`}
                      >
                        <td className="px-3 py-2.5 font-display text-[12.5px] font-bold uppercase tracking-wide text-bone">
                          {wk.label}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-ash">{wk.range}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-zinc-300">{wk.members}</td>
                        {wk.dayTotals.map((val, i) => (
                          <td key={i} className="px-2 py-2.5 text-right font-mono text-[11.5px] text-zinc-300">
                            {formatCompactScore(val)}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-acid-300">
                          {formatCompactScore(wk.total)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => selectWeek(wk.idx)}
                              disabled={active}
                              className={`rounded-sm border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${
                                active
                                  ? "border-acid/60 bg-acid/15 text-acid-300"
                                  : "border-line-strong bg-[#19100f] text-bone hover:border-acid hover:text-acid-300"
                              }`}
                            >
                              {active ? "Active" : "View"}
                            </button>
                            <a
                              href={`${basePath}/downloads/LastZ_Alliance_${wk.id}.csv`}
                              download
                              className="rounded-sm border border-line bg-[#140c0b] px-2 py-1 font-mono text-[10px] text-ash hover:border-acid hover:text-bone"
                            >
                              CSV
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Multi-week total trend + Member cross-week lookup */}
            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="dossier-card border border-line p-4 lg:col-span-5">
                <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                  Alliance Weekly Total Trend
                </div>
                <div className="space-y-3">
                  {archiveSummary.map((wk) => {
                    const pct = (wk.total / maxArchiveTotal) * 100;
                    const active = wk.idx === weekIdx;
                    return (
                      <button
                        key={wk.id}
                        type="button"
                        onClick={() => selectWeek(wk.idx)}
                        className="block w-full text-left"
                      >
                        <div className="flex items-baseline justify-between text-[12px]">
                          <span className={active ? "font-bold text-acid-300" : "text-bone"}>
                            {wk.label}{" "}
                            <span className="font-mono text-[10px] text-ash">({wk.range})</span>
                          </span>
                          <span className="font-mono text-[12px] font-semibold text-zinc-200 tabular-nums">
                            {formatScore(wk.total)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-3 w-full overflow-hidden rounded-sm bg-[#1f1312]">
                          <div
                            className={`h-full transition-all ${
                              active
                                ? "bg-gradient-to-r from-blood via-blood-300 to-acid"
                                : "bg-blood/70 hover:bg-blood"
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Member Cross-Week History */}
              <div className="dossier-card border border-line p-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                    Member History Across All Weeks
                  </div>
                  <select
                    aria-label="Select member to view historical scores"
                    value={historyMember}
                    onChange={(e) => setHistoryMember(e.target.value)}
                    className="max-w-[240px] rounded-sm border border-line-strong bg-[#120b0a] px-2.5 py-1 text-[12px] text-bone focus:border-acid focus:outline-none"
                  >
                    {allMemberNames.map((nm) => (
                      <option key={nm} value={nm}>
                        {nm}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-3 overflow-x-auto border border-line bg-[#0f0908]">
                  <table className="w-full border-collapse text-[12px] tabular-nums">
                    <thead className="bg-[#1b100f] text-[10px] uppercase tracking-[0.12em] text-[#c58f84]">
                      <tr className="border-b border-blood">
                        <th className="px-2.5 py-2 text-left">Week</th>
                        <th className="px-2 py-2 text-right">Rank</th>
                        {days.map((d) => (
                          <th key={d} className="px-1.5 py-2 text-right">
                            {d}
                          </th>
                        ))}
                        <th className="px-2.5 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {memberHistory.map((pt) => (
                        <tr key={pt.weekId} className="border-b border-[#261715] last:border-b-0">
                          <td className="px-2.5 py-2 font-medium text-bone">
                            {pt.weekLabel}
                            <span className="ml-1.5 hidden font-mono text-[10px] text-ash sm:inline">
                              {pt.range}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-acid-300">
                            {pt.rank !== null ? `#${pt.rank}` : "—"}
                          </td>
                          {days.map((_, i) => (
                            <td key={i} className="px-1.5 py-2 text-right font-mono text-[11px] text-zinc-300">
                              {pt.scores ? formatCompactScore(pt.scores[i] ?? 0) : "—"}
                            </td>
                          ))}
                          <td className="px-2.5 py-2 text-right font-mono font-semibold text-bone">
                            {pt.total !== null ? formatScore(pt.total) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Section 02: Daily Totals Bar Chart & Statistical Table */}
          <section className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="02"
              eyebrow={`${week.label} Breakdown`}
              title="Daily Totals & Distribution Stats"
              description="Saturday scores are derived as Weekly Total minus Monday–Friday sum because the in-game Saturday tab displays 'Settling'."
            />

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Bar Chart */}
              <div className="dossier-card border border-line p-4 lg:col-span-5">
                <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                  Daily alliance total ({week.label})
                </div>
                <svg viewBox="0 0 420 230" className="h-auto w-full">
                  {dayStats.map((d, i) => {
                    const barW = 42;
                    const gap = 22;
                    const x = 24 + i * (barW + gap);
                    const maxH = 165;
                    const h = Math.max(4, (d.total / maxDayTotal) * maxH);
                    const y = 195 - h;
                    const isSat = i === 5;
                    return (
                      <g key={d.label}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={h}
                          rx={2}
                          fill={isSat ? "#f2a900" : "#c8102e"}
                          fillOpacity={isSat ? 0.88 : 0.78}
                        />
                        <text
                          x={x + barW / 2}
                          y={y - 6}
                          textAnchor="middle"
                          fill="#ece3d4"
                          fontSize="10"
                          fontWeight="600"
                        >
                          {formatCompactScore(d.total)}
                        </text>
                        <text
                          x={x + barW / 2}
                          y={214}
                          textAnchor="middle"
                          fill={isSat ? "#ffcf5c" : "#a08d80"}
                          fontSize="10.5"
                        >
                          {days[i]}
                        </text>
                      </g>
                    );
                  })}
                  <line x1="16" y1="196" x2="404" y2="196" stroke="#33201d" strokeWidth="1" />
                </svg>
              </div>

              {/* Stats Table */}
              <div className="overflow-x-auto border border-line bg-[#0f0908] lg:col-span-7">
                <table className="w-full border-collapse text-[12px] tabular-nums">
                  <thead className="bg-[#1b100f] text-[10px] uppercase tracking-[0.12em] text-[#c58f84]">
                    <tr className="border-b-2 border-blood">
                      <th className="px-3 py-2 text-left">Day</th>
                      <th className="px-2.5 py-2 text-right">Total</th>
                      <th className="px-2.5 py-2 text-right">Mean</th>
                      <th className="px-2.5 py-2 text-right">Median</th>
                      <th className="px-2.5 py-2 text-right">Max</th>
                      <th className="px-2.5 py-2 text-right">Active</th>
                      <th className="px-2.5 py-2 text-right">Med/Mean</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((s) => (
                      <tr
                        key={s.label}
                        className={`border-b border-[#261715] ${
                          s.isWeekTotal
                            ? "bg-acid/[0.08] font-bold text-[#ffd79a]"
                            : "odd:bg-white/[0.012] hover:bg-blood/10"
                        }`}
                      >
                        <td className="px-3 py-2 font-medium text-[#e6c9a8]">{s.label}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{formatCompactScore(s.total)}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{formatCompactScore(s.mean)}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{formatCompactScore(s.median)}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{formatCompactScore(s.max)}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{s.active}</td>
                        <td className="px-2.5 py-2 text-right font-mono">{(s.medianRatio * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Section 03: Rank Trajectory Bump Chart */}
          <section className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="03"
              eyebrow="Daily Rank Flow"
              title={`Rank Trajectory (${week.label})`}
              description={
                pinned.length > 0
                  ? `Showing ${bumpRows.length} pinned member(s) from the table below.`
                  : "Showing top 10 members by weekly total. Click any row in the pivot table below to pin and compare specific members."
              }
              action={
                pinned.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPinned([])}
                    className="rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-acid-300 hover:border-acid"
                  >
                    Reset to Top 10
                  </button>
                ) : undefined
              }
            />

            <div className="mt-4 overflow-x-auto border border-line bg-[#0f0908] p-3">
              <svg viewBox="0 0 880 310" className="h-auto min-w-[680px] w-full">
                {[
                  1,
                  Math.round(maxBumpRank * 0.25),
                  Math.round(maxBumpRank * 0.5),
                  Math.round(maxBumpRank * 0.75),
                  maxBumpRank,
                ].map((rk) => {
                  const y = 26 + ((rk - 1) / Math.max(1, maxBumpRank - 1)) * 246;
                  return (
                    <g key={rk}>
                      <line x1="54" y1={y} x2="730" y2={y} stroke="#2a1917" strokeWidth="1" />
                      <text x="44" y={y + 4} textAnchor="end" fill="#8f776d" fontSize="10">
                        #{rk}
                      </text>
                    </g>
                  );
                })}

                {days.map((d, i) => {
                  const x = 68 + (i / (days.length - 1)) * 645;
                  return (
                    <g key={d}>
                      <line x1={x} y1="20" x2={x} y2="278" stroke="#241513" strokeDasharray="3 3" />
                      <text
                        x={x}
                        y="298"
                        textAnchor="middle"
                        fill={i === 5 ? "#ffcf5c" : "#a08d80"}
                        fontSize="11"
                        fontWeight="600"
                      >
                        {d}
                      </text>
                    </g>
                  );
                })}

                {bumpRows.map((r) => {
                  const color = colorMap.get(r.name) ?? "#ffcf5c";
                  const pts = days.map((_, i) => {
                    const rk = Math.min(maxBumpRank, Math.max(1, r.ranks[i] || maxBumpRank));
                    const x = 68 + (i / (days.length - 1)) * 645;
                    const y = 26 + ((rk - 1) / Math.max(1, maxBumpRank - 1)) * 246;
                    return { x, y, rk };
                  });
                  const pathD = pts
                    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                    .join(" ");
                  const last = pts[pts.length - 1];
                  return (
                    <g key={r.name}>
                      <path d={pathD} fill="none" stroke={color} strokeWidth="2.2" strokeOpacity="0.9" />
                      {pts.map((p, idx) => (
                        <circle key={idx} cx={p.x} cy={p.y} r="3.4" fill={color} stroke="#0a0606" strokeWidth="1" />
                      ))}
                      <text x={last.x + 10} y={last.y + 3.5} fill={color} fontSize="10.5" fontWeight="600">
                        #{r.rank} {r.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Section 04: Movers + Cross-Week Comparison */}
          <section className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="04"
              eyebrow="Momentum"
              title={
                compareWeek
                  ? `Movers & ${compareWeek.label} → ${week.label} Comparison`
                  : `Biggest Movers (${week.label})`
              }
              description="Rank climbers and fallers within the week, alongside head-to-head comparison against any selected past week."
            />

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="dossier-card border border-line p-4">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5fd0a8]">
                  Top Climbers (Mon → Sat)
                </h3>
                <div className="mt-2 divide-y divide-[#261715]">
                  {intraMovers.climbers.map((m) => (
                    <div key={m.name} className="flex items-center justify-between py-2 text-[13px]">
                      <span className="font-medium text-bone">{m.name}</span>
                      <span className="font-mono text-[12px] text-ash tabular-nums">
                        #{m.from} → #{m.to}{" "}
                        <span className="ml-1 font-bold text-[#5fd0a8]">▲{m.delta}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="dossier-card border border-line p-4">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#ff6b6b]">
                  Biggest Drops (Mon → Sat)
                </h3>
                <div className="mt-2 divide-y divide-[#261715]">
                  {intraMovers.fallers.map((m) => (
                    <div key={m.name} className="flex items-center justify-between py-2 text-[13px]">
                      <span className="font-medium text-bone">{m.name}</span>
                      <span className="font-mono text-[12px] text-ash tabular-nums">
                        #{m.from} → #{m.to}{" "}
                        <span className="ml-1 font-bold text-[#ff6b6b]">
                          {m.delta < 0 ? `▼${Math.abs(m.delta)}` : "—"}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {compareWeek && wowChanges.length > 0 ? (
              <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="dossier-card border border-line p-4">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-acid-300">
                    Biggest Score Gains ({compareWeek.label} → {week.label})
                  </h3>
                  <div className="mt-2 divide-y divide-[#261715]">
                    {wowChanges
                      .slice()
                      .sort((a, b) => b.deltaTotal - a.deltaTotal)
                      .slice(0, 6)
                      .map((c) => (
                        <div key={c.name} className="flex items-center justify-between py-2 text-[13px]">
                          <span className="font-medium text-bone">{c.name}</span>
                          <span className="font-mono text-[12px] font-bold text-[#5fd0a8] tabular-nums">
                            {c.deltaTotal >= 0 ? "+" : ""}
                            {formatCompactScore(c.deltaTotal)} (#{c.prevRank}→#{c.rank})
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="dossier-card border border-line p-4">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-acid-300">
                    Biggest Rank Jumps ({compareWeek.label} → {week.label})
                  </h3>
                  <div className="mt-2 divide-y divide-[#261715]">
                    {wowChanges
                      .slice()
                      .sort((a, b) => b.deltaRank - a.deltaRank)
                      .slice(0, 6)
                      .map((c) => (
                        <div key={c.name} className="flex items-center justify-between py-2 text-[13px]">
                          <span className="font-medium text-bone">{c.name}</span>
                          <span className="font-mono text-[12px] font-bold text-[#5fd0a8] tabular-nums">
                            ▲{c.deltaRank} (#{c.prevRank}→#{c.rank})
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            ) : null}
          </section>

          {/* Section 05: Full Roster Pivot Table */}
          <section className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="05"
              eyebrow="Full Roster"
              title={`${week.label} Member Rank & Score Pivot (${week.rows.length})`}
              description="Click column headers to sort; click any row to pin on the Bump Chart and load that member's multi-week history in Section 01."
            />

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <div className="inline-flex overflow-hidden rounded-sm border border-line-strong bg-[#120b0a]">
                {(
                  [
                    ["rank", "Ranks"],
                    ["score", "Scores"],
                    ["both", "Rank + Score"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTableMode(m)}
                    className={`border-r border-[#3a201d] px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] last:border-r-0 transition-colors ${
                      tableMode === m
                        ? "bg-gradient-to-b from-[#d0142f] to-[#8c0c1c] text-[#fff2e6]"
                        : "text-ash hover:text-acid-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ash"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter member name..."
                  className="w-full rounded-sm border border-line-strong bg-[#120b0a] py-1.5 pl-8 pr-3 text-[12px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="ml-auto rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-display text-[11px] uppercase tracking-[0.1em] text-ash hover:border-blood hover:text-bone"
              >
                {expanded ? "Collapse" : "Show All Rows"}
              </button>
            </div>

            <div
              className={`mt-4 overflow-auto border border-line bg-[#0f0908] ${
                expanded ? "" : "max-h-[600px]"
              }`}
            >
              <table className="min-w-[820px] w-full border-collapse text-[12.5px] tabular-nums">
                <thead className="sticky top-0 z-10 bg-[#1b100f] text-[10px] uppercase tracking-[0.12em] text-[#c58f84]">
                  <tr className="border-b-2 border-blood">
                    <th
                      onClick={() => toggleSort("rank")}
                      className="cursor-pointer px-2.5 py-2.5 text-right hover:text-acid-300"
                    >
                      #
                    </th>
                    <th
                      onClick={() => toggleSort("name")}
                      className="cursor-pointer px-3 py-2.5 text-left hover:text-acid-300"
                    >
                      Member
                    </th>
                    {days.map((d, i) => (
                      <th
                        key={d}
                        onClick={() => toggleSort(`d${i}` as SortKey)}
                        className={`cursor-pointer px-2 py-2.5 text-right hover:text-acid-300 ${
                          i === 5 ? "bg-[#241512] text-acid-300" : ""
                        }`}
                      >
                        {i === 5 ? `${d}*` : d}
                      </th>
                    ))}
                    <th
                      onClick={() => toggleSort("total")}
                      className="cursor-pointer px-3 py-2.5 text-right hover:text-acid-300"
                    >
                      Total
                    </th>
                    <th
                      onClick={() => toggleSort("delta")}
                      className="cursor-pointer px-2.5 py-2.5 text-right hover:text-acid-300"
                    >
                      Mon→Sat
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => {
                    const isPinned = pinned.includes(r.name);
                    const dotColor = colorMap.get(r.name);
                    const delta = (r.ranks[0] ?? r.rank) - (r.ranks[5] ?? r.rank);
                    return (
                      <tr
                        key={r.name}
                        onClick={() => {
                          togglePin(r.name);
                          setHistoryMember(r.name);
                        }}
                        className={`cursor-pointer border-b border-[#261715] transition-colors hover:bg-blood/15 ${
                          isPinned
                            ? "bg-blood/15 shadow-[inset_3px_0_0_#f2a900]"
                            : "odd:bg-white/[0.012]"
                        }`}
                      >
                        <td className="px-2.5 py-2 text-right font-mono text-[11.5px] text-ash">
                          {r.rank}
                        </td>
                        <td className="px-3 py-2 font-medium text-bone">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: dotColor ?? "#4a2a26" }}
                            />
                            {r.name}
                          </span>
                        </td>
                        {days.map((_, i) => {
                          const rk = r.ranks[i] ?? 0;
                          const sc = r.scores[i] ?? 0;
                          const hs = tableMode === "score" ? null : heatStyle(rk);
                          return (
                            <td
                              key={i}
                              className={`px-2 py-2 text-right font-mono text-[11.5px] ${
                                i === 5 ? "bg-acid/[0.04]" : ""
                              }`}
                              style={hs ? { backgroundColor: hs.bg, color: hs.fg } : undefined}
                            >
                              {tableMode === "rank"
                                ? rk
                                : tableMode === "score"
                                  ? formatCompactScore(sc)
                                  : `${rk} · ${formatCompactScore(sc)}`}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-right font-mono font-semibold text-bone">
                          {formatScore(r.total)}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right font-mono text-[11.5px] font-bold ${
                            delta > 0
                              ? "text-[#5fd0a8]"
                              : delta < 0
                                ? "text-[#ff6b6b]"
                                : "text-ash"
                          }`}
                        >
                          {delta > 0 ? `▲${delta}` : delta < 0 ? `▼${Math.abs(delta)}` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </main>
        <ReportFooter />
      </div>
    </div>
  );
}

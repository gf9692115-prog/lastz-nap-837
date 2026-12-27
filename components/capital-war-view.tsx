"use client";

import { useMemo, useState } from "react";
import {
  Crown,
  Download,
  FileSpreadsheet,
  Radio,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";

import { formatScore, getCapitalWarData, getCapitalWarRounds } from "@/lib/report-data";

import { ReportBackgroundEffects, ReportFooter } from "./report-shell";
import { SectionHeading } from "./section-heading";
import { SiteHeader } from "./site-header";

export function CapitalWarView() {
  const archive = useMemo(() => getCapitalWarRounds(), []);
  const latestId = archive.rounds[archive.rounds.length - 1]?.id ?? "round3";
  const [roundId, setRoundId] = useState<string>(latestId);

  const data = useMemo(() => getCapitalWarData("837", roundId), [roundId]);
  const [serverFilter, setServerFilter] = useState<"all" | "837" | "other">("all");
  const [allianceFilter, setAllianceFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [s837AllianceFilter, setS837AllianceFilter] = useState<string>("all");
  const [s837Query, setS837Query] = useState("");

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
  const activeRound = data.currentRound;
  const activeRoundId = activeRound?.id ?? latestId;

  const filtered837 = useMemo(() => {
    const q = s837Query.trim().toLowerCase();
    return data.focusRows
      .map((r, idx) => ({ ...r, serverRank: idx + 1 }))
      .filter((r) => {
        if (s837AllianceFilter !== "all" && r.alliance !== s837AllianceFilter) return false;
        if (q) {
          const hay = `${r.serverRank} ${r.rank} ${r.name} ${r.alliance}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [data.focusRows, s837AllianceFilter, s837Query]);

  const filteredTop100 = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (serverFilter === "837" && r.server !== "837") return false;
      if (serverFilter === "other" && r.server === "837") return false;
      if (allianceFilter !== "all" && r.alliance !== allianceFilter) return false;
      if (q) {
        const hay = `${r.rank} ${r.name} #${r.server} ${r.alliance}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.rows, serverFilter, allianceFilter, query]);

  const best837 = data.focusRows[0];
  const topAlliance = data.alliances[0];
  const total837Points = data.focusRows.reduce((s, r) => s + r.score, 0);

  const handleSelectRound = (id: string) => {
    setRoundId(id);
    setAllianceFilter("all");
    setS837AllianceFilter("all");
    setServerFilter("all");
    setQuery("");
    setS837Query("");
  };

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
                  <span className="stamp stamp-gold">SvS · Capital War</span>
                  {activeRound?.outcome ? (
                    <span className="stamp border-[#5fd0a8]/40 bg-[#0d241c] text-[#7be3be]">
                      <Trophy className="h-3 w-3" />
                      {activeRound.outcome}
                    </span>
                  ) : null}
                  <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.18em] text-[#9c6a62] sm:inline">
                    {activeRound?.date ?? archive.generated} · Cross-server top 100 · verified screenshots
                  </span>
                </div>

                <div className="mt-5 flex items-center gap-4 sm:gap-6">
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
                    <Crown className="relative h-8 w-8 text-acid-300 sm:h-9 sm:w-9" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#c08078]">
                      Last Z: Survival Shooter · Server 837 vs Server {data.opponentServer}
                    </div>
                    <h1 className="hero-title-metal mt-1 font-decor text-[clamp(2.2rem,7vw,4.5rem)] uppercase leading-[0.9] tracking-[0.01em]">
                      CAPITAL WAR REPORT
                    </h1>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
                      <span className="text-acid-300">
                        {data.focusRows.length} Server 837 survivors in top 100
                      </span>
                      <span className="text-blood-300">/</span>
                      <span>{data.alliances.length} alliances represented</span>
                      <span className="text-blood-300">/</span>
                      <span>837 total: {formatScore(total837Points)} pts</span>
                    </div>
                  </div>
                </div>

                {/* Round Switcher + Downloads */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {archive.rounds
                      .slice()
                      .reverse()
                      .map((rnd) => {
                        const active = rnd.id === activeRoundId;
                        return (
                          <button
                            key={rnd.id}
                            type="button"
                            onClick={() => handleSelectRound(rnd.id)}
                            className={`rounded-sm border px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                              active
                                ? "border-blood bg-gradient-to-b from-[#d0142f] to-[#8c0c1c] text-[#fff2e6]"
                                : "border-line-strong bg-[#140c0b] text-ash hover:border-acid hover:text-acid-300"
                            }`}
                          >
                            {rnd.label} · #{rnd.opponent} ({rnd.date.slice(5)})
                          </button>
                        );
                      })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`${basePath}/downloads/LastZ_SvS_Server837_Report.xlsx`}
                      download
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-acid-300 transition-colors hover:border-acid"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      Excel (All Rounds + 837)
                    </a>
                    <a
                      href={`${basePath}/downloads/LastZ_SvS_Server837_${activeRoundId}.csv`}
                      download
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-bone transition-colors hover:border-acid hover:text-acid-300"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      837 Members CSV
                    </a>
                    <a
                      href={`${basePath}/downloads/LastZ_SvS_Top100_${activeRoundId}.csv`}
                      download
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-ash transition-colors hover:border-acid hover:text-bone"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Top 100 CSV
                    </a>
                  </div>
                </div>

                {/* KPI Grid */}
                <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Ranked Players
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[30px] leading-none tabular-nums">
                      {data.rows.length}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d]">
                      100/100 verified from screenshots
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      From Server 837
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[30px] leading-none tabular-nums">
                      {data.focusRows.length}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d]">
                      across {data.alliances.length} alliances · {formatScore(total837Points)} pts
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Best 837 Player
                    </div>
                    <div
                      className="kpi-value mt-1.5 truncate font-decor text-[28px] leading-none"
                      title={best837?.name}
                    >
                      {best837?.name ?? "—"}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      {best837 ? `#${best837.rank} overall · ${formatScore(best837.score)} pts` : "—"}
                    </div>
                  </div>

                  <div className="relative overflow-hidden border border-line-strong bg-[linear-gradient(180deg,#1d1211_0%,#130b0a_100%)] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_10px_26px_rgba(0,0,0,.55)]">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-blood to-blood-600" />
                    <div className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#c08078]">
                      Top 837 Alliance
                    </div>
                    <div className="kpi-value mt-1.5 font-decor text-[30px] leading-none">
                      {topAlliance?.alliance ?? "—"}
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#8f776d] tabular-nums">
                      {topAlliance
                        ? `${topAlliance.members.length} ranked · ${formatScore(topAlliance.totalScore)} pts`
                        : "—"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 01: Server 837 by Alliance */}
          <section className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="01"
              eyebrow="Server 837 Breakdown"
              title="Individual Scores by Alliance"
              description="Server 837 survivors who reached the cross-server top 100 grouped by alliance; click any card header to filter the tables below."
            />

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {data.alliances.map((group) => {
                const selected = allianceFilter === group.alliance;
                return (
                  <div
                    key={group.alliance}
                    className={`dossier-card flex flex-col border transition-colors ${
                      selected ? "border-acid" : "border-line-strong"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (selected) {
                          setAllianceFilter("all");
                          setS837AllianceFilter("all");
                        } else {
                          setServerFilter("837");
                          setAllianceFilter(group.alliance);
                          setS837AllianceFilter(group.alliance);
                        }
                      }}
                      className="flex items-baseline justify-between gap-2 border-b border-line bg-black/25 px-4 py-3 text-left transition-colors hover:bg-blood/10"
                    >
                      <span className="flex items-center gap-2 font-decor text-[20px] tracking-[0.08em] text-acid-300">
                        <Users className="h-4 w-4 text-blood-300" aria-hidden="true" />
                        {group.alliance}
                      </span>
                      <span className="font-mono text-[10px] tracking-wide text-ash tabular-nums">
                        {group.members.length} ranked · {formatScore(group.totalScore)}
                      </span>
                    </button>

                    <div className="flex-1 overflow-x-auto px-3 py-2">
                      <table className="w-full border-collapse text-[12.5px] tabular-nums">
                        <thead>
                          <tr className="border-b border-line text-[10px] uppercase tracking-[0.12em] text-[#c58f84]">
                            <th className="w-10 py-1.5 pr-2 text-right">#</th>
                            <th className="py-1.5 text-left">Survivor</th>
                            <th className="py-1.5 text-right">Points</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.members.map((m) => (
                            <tr
                              key={m.rank}
                              className="border-b border-[#241615] last:border-b-0 hover:bg-blood/10"
                            >
                              <td className="py-1.5 pr-2 text-right font-mono text-[11px] text-ash">
                                {m.rank}
                              </td>
                              <td className="py-1.5 font-medium text-bone">{m.name}</td>
                              <td className="py-1.5 text-right font-mono text-[12px] text-zinc-300">
                                {formatScore(m.score)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 02: Dedicated Server 837 Members Roster */}
          <section id="server837" className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index="02"
              eyebrow="Server 837 Roster"
              title={`Server 837 Ranked Members (${data.focusRows.length})`}
              description={`Complete list of all ${data.focusRows.length} Server 837 survivors in the cross-server Top 100, ranked within #837 with alliance share and round-over-round delta.`}
            />

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter Server 837 by alliance"
                value={s837AllianceFilter}
                onChange={(e) => setS837AllianceFilter(e.target.value)}
                className="rounded-sm border border-line-strong bg-[#120b0a] px-2.5 py-1.5 text-[12px] text-bone focus:border-acid focus:outline-none"
              >
                <option value="all">All 837 alliances ({data.focusRows.length})</option>
                {data.alliances.map((g) => (
                  <option key={g.alliance} value={g.alliance}>
                    [{g.alliance}] ({g.members.length})
                  </option>
                ))}
              </select>

              <div className="relative min-w-[200px] flex-1 sm:max-w-[280px]">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ash"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={s837Query}
                  onChange={(e) => setS837Query(e.target.value)}
                  placeholder="Search 837 survivor or alliance..."
                  className="w-full rounded-sm border border-line-strong bg-[#120b0a] py-1.5 pl-8 pr-3 text-[12px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                />
              </div>

              <a
                href={`${basePath}/downloads/LastZ_SvS_Server837_${activeRoundId}.csv`}
                download
                className="ml-auto inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-[#19100f] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-acid-300 hover:border-acid"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export 837 CSV ({data.focusRows.length})
              </a>
            </div>

            <div className="mt-4 max-h-[520px] overflow-auto border border-line bg-[#0f0908]">
              <table className="w-full border-collapse text-[13px] tabular-nums">
                <thead className="sticky top-0 z-10 bg-[#1b100f] text-[10px] uppercase tracking-[0.14em] text-[#c58f84]">
                  <tr className="border-b-2 border-blood">
                    <th className="w-16 px-3 py-2.5 text-right">837 #</th>
                    <th className="w-16 px-3 py-2.5 text-right">Overall</th>
                    <th className="px-3 py-2.5 text-left">Survivor</th>
                    <th className="px-3 py-2.5 text-left">Alliance</th>
                    <th className="px-3 py-2.5 text-right">Points</th>
                    <th className="hidden px-3 py-2.5 text-right sm:table-cell">Prev Round</th>
                    <th className="hidden px-3 py-2.5 text-right md:table-cell">Δ Points</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered837.map((r) => {
                    const prev = data.prevByRank.get(r.rank);
                    const delta = prev ? r.score - prev.score : null;
                    return (
                      <tr
                        key={r.rank}
                        className="border-b border-[#261715] odd:bg-white/[0.012] hover:bg-blood/15"
                      >
                        <td className="border-l-[3px] border-l-acid px-3 py-2 text-right font-mono text-[12px] font-bold text-acid-300">
                          {r.serverRank}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-ash">
                          #{r.rank}
                        </td>
                        <td className="px-3 py-2 font-medium text-bone">{r.name}</td>
                        <td className="px-3 py-2 font-mono text-[12px] text-zinc-300">
                          [{r.alliance}]
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12.5px] font-semibold text-zinc-100">
                          {formatScore(r.score)}
                        </td>
                        <td className="hidden px-3 py-2 text-right font-mono text-[11.5px] text-ash sm:table-cell">
                          {prev ? `#${prev.rank} · ${formatScore(prev.score)}` : "New"}
                        </td>
                        <td className="hidden px-3 py-2 text-right font-mono text-[12px] font-bold md:table-cell">
                          {delta !== null ? (
                            <span className={delta >= 0 ? "text-[#5fd0a8]" : "text-[#ff6b6b]"}>
                              {delta >= 0 ? "+" : ""}
                              {formatScore(delta)}
                            </span>
                          ) : (
                            <span className="text-ash">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 03: Vs Previous Round */}
          {data.prevRound ? (
            <section className="dossier-panel mt-7 p-5 sm:p-6">
              <SectionHeading
                index="03"
                eyebrow="Historical Delta"
                title={`Vs ${data.prevRound.label} (${data.prevRound.date})`}
                description={`${data.comparisons.length} Server 837 players appeared on both Capital War boards — rank and point changes against ${data.prevRound.label}.`}
              />

              <div className="mt-5 max-h-[380px] overflow-auto border border-line bg-[#0f0908]">
                <table className="w-full border-collapse text-[13px] tabular-nums">
                  <thead className="sticky top-0 z-10 bg-[#1b100f] text-[10px] uppercase tracking-[0.14em] text-[#c58f84]">
                    <tr className="border-b-2 border-blood">
                      <th className="px-3 py-2.5 text-left">Survivor</th>
                      <th className="px-3 py-2.5 text-left">Alliance</th>
                      <th className="px-3 py-2.5 text-right">Rank</th>
                      <th className="px-3 py-2.5 text-right">Points</th>
                      <th className="px-3 py-2.5 text-right">Δ Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.comparisons.map((c) => {
                      const up = c.deltaScore >= 0;
                      return (
                        <tr
                          key={c.rank}
                          className="border-b border-[#261715] odd:bg-white/[0.012] hover:bg-blood/10"
                        >
                          <td className="px-3 py-2 font-medium text-bone">{c.name}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ash">
                            #{c.server} [{c.alliance}]
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[12px] text-zinc-300">
                            #{c.prevRank} → <span className="text-acid-300">#{c.rank}</span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[12px] text-zinc-300">
                            {formatScore(c.prevScore)} → {formatScore(c.score)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono text-[12px] font-bold ${
                              up ? "text-[#5fd0a8]" : "text-[#ff6b6b]"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              {up ? (
                                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {up ? "+" : ""}
                              {formatScore(c.deltaScore)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {/* Section 04: Cross-server Top 100 */}
          <section id="top100" className="dossier-panel mt-7 p-5 sm:p-6">
            <SectionHeading
              index={data.prevRound ? "04" : "03"}
              eyebrow="Full Standings"
              title="Cross-Server Top 100"
              description="Amber-highlighted rows belong to Server 837. Filter by server, alliance, or search any survivor."
            />

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <div className="inline-flex overflow-hidden rounded-sm border border-line-strong bg-[#120b0a]">
                {(
                  [
                    ["all", `All (${data.rows.length})`],
                    ["837", `Server 837 (${data.focusRows.length})`],
                    [
                      "other",
                      `Server ${data.opponentServer} (${data.rows.length - data.focusRows.length})`,
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setServerFilter(key);
                      if (key === "other") setAllianceFilter("all");
                    }}
                    className={`border-r border-[#3a201d] px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] last:border-r-0 transition-colors ${
                      serverFilter === key
                        ? "bg-gradient-to-b from-[#d0142f] to-[#8c0c1c] text-[#fff2e6]"
                        : "text-ash hover:text-acid-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by alliance"
                value={allianceFilter}
                onChange={(e) => setAllianceFilter(e.target.value)}
                className="rounded-sm border border-line-strong bg-[#120b0a] px-2.5 py-1.5 text-[12px] text-bone focus:border-acid focus:outline-none"
              >
                <option value="all">All alliances</option>
                {Array.from(new Set(data.rows.map((r) => r.alliance)))
                  .sort()
                  .map((a) => (
                    <option key={a} value={a}>
                      [{a}]
                    </option>
                  ))}
              </select>

              <div className="relative min-w-[200px] flex-1 sm:max-w-[280px]">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ash"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, rank, alliance..."
                  className="w-full rounded-sm border border-line-strong bg-[#120b0a] py-1.5 pl-8 pr-3 text-[12px] text-bone placeholder:text-zinc-600 focus:border-acid focus:outline-none"
                />
              </div>

              {allianceFilter !== "all" || serverFilter !== "all" || query ? (
                <button
                  type="button"
                  onClick={() => {
                    setServerFilter("all");
                    setAllianceFilter("all");
                    setQuery("");
                  }}
                  className="rounded-sm border border-line-strong bg-[#19100f] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-acid-300 hover:border-acid"
                >
                  Reset ({filteredTop100.length})
                </button>
              ) : null}
            </div>

            <div className="mt-4 max-h-[620px] overflow-auto border border-line bg-[#0f0908]">
              <table className="w-full border-collapse text-[13px] tabular-nums">
                <thead className="sticky top-0 z-10 bg-[#1b100f] text-[10px] uppercase tracking-[0.14em] text-[#c58f84]">
                  <tr className="border-b-2 border-blood">
                    <th className="w-14 px-3 py-2.5 text-right">#</th>
                    <th className="px-3 py-2.5 text-left">Survivor</th>
                    <th className="px-3 py-2.5 text-left">Server · Alliance</th>
                    <th className="px-3 py-2.5 text-right">Points</th>
                    <th className="hidden px-3 py-2.5 text-right sm:table-cell">Previous</th>
                    <th className="hidden px-3 py-2.5 text-right md:table-cell">Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTop100.map((r) => {
                    const is837 = r.server === "837";
                    const prev = data.prevByRank.get(r.rank);
                    const delta = prev ? r.score - prev.score : null;
                    return (
                      <tr
                        key={r.rank}
                        className={`border-b border-[#261715] transition-colors hover:bg-blood/15 ${
                          is837 ? "bg-acid/[0.06]" : "odd:bg-white/[0.01]"
                        }`}
                      >
                        <td
                          className={`px-3 py-2 text-right font-mono text-[12px] ${
                            is837 ? "border-l-[3px] border-l-acid font-bold text-acid-300" : "text-ash"
                          }`}
                        >
                          {r.rank}
                        </td>
                        <td className="px-3 py-2 font-medium text-bone">{r.name}</td>
                        <td className="px-3 py-2 font-mono text-[12px]">
                          <span className={is837 ? "font-bold text-acid-300" : "text-zinc-400"}>
                            #{r.server}
                          </span>{" "}
                          <span className="text-ash">{r.alliance}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12.5px] text-zinc-200">
                          {formatScore(r.score)}
                        </td>
                        <td className="hidden px-3 py-2 text-right font-mono text-[11.5px] text-ash sm:table-cell">
                          {prev ? `#${prev.rank} · ${formatScore(prev.score)}` : "—"}
                        </td>
                        <td className="hidden px-3 py-2 text-right font-mono text-[12px] font-bold md:table-cell">
                          {delta !== null ? (
                            <span className={delta >= 0 ? "text-[#5fd0a8]" : "text-[#ff6b6b]"}>
                              {delta >= 0 ? "+" : ""}
                              {formatScore(delta)}
                            </span>
                          ) : null}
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

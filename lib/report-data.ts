import allianceWeeksRaw from "./data/alliance-weeks.json";
import capitalWarPrevRaw from "./data/capital-war-prev.json";
import capitalWarRaw from "./data/capital-war.json";
import capitalWarRoundsRaw from "./data/capital-war-rounds.json";

export interface CapitalWarRow {
  rank: number;
  name: string;
  server: string;
  alliance: string;
  score: number;
  frame?: string;
}

export interface CapitalWarRound {
  id: string;
  label: string;
  date: string;
  opponent: string;
  outcome: string;
  rows: CapitalWarRow[];
}

export interface CapitalWarRoundsPayload {
  generated: string;
  focusServer: string;
  rounds: CapitalWarRound[];
}

export interface CapitalWarComparison {
  name: string;
  server: string;
  alliance: string;
  rank: number;
  prevRank: number;
  score: number;
  prevScore: number;
  deltaScore: number;
  deltaRank: number;
}

export interface AllianceGroup {
  alliance: string;
  members: CapitalWarRow[];
  totalScore: number;
}

export interface AllianceWeekRow {
  name: string;
  rank: number;
  total: number;
  scores: number[];
  ranks: number[];
}

export interface AllianceWeek {
  id: string;
  label: string;
  range: string;
  captured: string;
  rows: AllianceWeekRow[];
}

export interface AllianceWeeksPayload {
  generated: string;
  days: string[];
  weeks: AllianceWeek[];
}

export interface DailyStat {
  label: string;
  total: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  active: number;
  medianRatio: number;
  isWeekTotal?: boolean;
}

function normName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, "").toLowerCase();
}

export function getCapitalWarRounds(): CapitalWarRoundsPayload {
  return capitalWarRoundsRaw as CapitalWarRoundsPayload;
}

export function getCapitalWarData(focusServer = "837", roundId?: string) {
  const payload = getCapitalWarRounds();
  const rounds = payload.rounds;
  const idx = roundId
    ? Math.max(0, rounds.findIndex((r) => r.id === roundId))
    : Math.max(0, rounds.length - 1);
  const currentRound = rounds[idx];
  const prevRound = idx > 0 ? rounds[idx - 1] : undefined;

  const rows: CapitalWarRow[] = (
    currentRound ? currentRound.rows : (capitalWarRaw as CapitalWarRow[])
  )
    .slice()
    .sort((a, b) => a.rank - b.rank);
  const prevRows: CapitalWarRow[] = (
    prevRound
      ? prevRound.rows
      : roundId
        ? []
        : (capitalWarPrevRaw as CapitalWarRow[])
  )
    .slice()
    .sort((a, b) => a.rank - b.rank);

  const prevExact = new Map<string, CapitalWarRow>();
  const prevNorm = new Map<string, CapitalWarRow>();
  for (const row of prevRows) {
    prevExact.set(row.name, row);
    prevNorm.set(normName(row.name), row);
  }

  const findPrev = (name: string): CapitalWarRow | undefined =>
    prevExact.get(name) ?? prevNorm.get(normName(name));

  const focusRows = rows.filter((r) => r.server === focusServer);
  const groupMap = new Map<string, CapitalWarRow[]>();
  for (const r of focusRows) {
    const list = groupMap.get(r.alliance) ?? [];
    list.push(r);
    groupMap.set(r.alliance, list);
  }

  const alliances: AllianceGroup[] = Array.from(groupMap.entries())
    .map(([alliance, members]) => ({
      alliance,
      members,
      totalScore: members.reduce((sum, m) => sum + m.score, 0),
    }))
    .sort((a, b) => b.totalScore - a.totalScore);

  const comparisons: CapitalWarComparison[] = [];
  const prevByRank = new Map<number, CapitalWarRow>();
  for (const r of rows) {
    const p = findPrev(r.name);
    if (p) {
      prevByRank.set(r.rank, p);
      comparisons.push({
        name: r.name,
        server: r.server,
        alliance: r.alliance,
        rank: r.rank,
        prevRank: p.rank,
        score: r.score,
        prevScore: p.score,
        deltaScore: r.score - p.score,
        deltaRank: p.rank - r.rank,
      });
    }
  }
  comparisons.sort((a, b) => b.deltaScore - a.deltaScore);

  const servers = Array.from(new Set(rows.map((r) => r.server))).sort();
  const opponentServer =
    currentRound?.opponent ??
    servers.find((s) => s !== focusServer) ??
    "Opponent";

  return {
    focusServer,
    opponentServer,
    currentRound,
    prevRound,
    rounds,
    servers,
    rows,
    focusRows,
    alliances,
    comparisons,
    prevByRank,
  };
}

export function getAllianceWeeksData(): AllianceWeeksPayload {
  return allianceWeeksRaw as AllianceWeeksPayload;
}

export function computeDailyStats(week: AllianceWeek, days: string[]): DailyStat[] {
  const calc = (label: string, values: number[], isWeekTotal = false): DailyStat => {
    const n = values.length || 1;
    const total = values.reduce((s, v) => s + v, 0);
    const mean = total / n;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length === 0
        ? 0
        : sorted.length % 2 === 1
          ? sorted[mid]
          : (sorted[mid - 1] + sorted[mid]) / 2;
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);
    const min = sorted[0] ?? 0;
    const max = sorted[sorted.length - 1] ?? 0;
    const active = values.filter((v) => v > 0).length;
    return {
      label,
      total,
      mean,
      median,
      stdDev,
      min,
      max,
      active,
      medianRatio: mean > 0 ? median / mean : 0,
      isWeekTotal,
    };
  };

  const out: DailyStat[] = days.map((day, idx) =>
    calc(
      idx === 5 ? `${day} (est.)` : day,
      week.rows.map((r) => r.scores[idx] ?? 0),
    ),
  );
  out.push(
    calc(
      "Week Total",
      week.rows.map((r) => r.total),
      true,
    ),
  );
  return out;
}

const ALLIANCE_NAME_ALIASES: Record<string, string> = {
  petitreve: "petitreve",
  chff: "chef",
  chef: "chef",
  chf: "chef",
  lazb: "lazb",
  sempak: "sempak",
  simba: "simba",
  vecihikix: "vecihikix",
  xquenazx: "xquenazx",
  drifo: "drifi",
  drifi: "drifi",
  kilbil103: "killbill03",
  killbil03: "killbill03",
  killbill03: "killbill03",
  pinkpearl: "pinkpearll",
  pinkpearll: "pinkpearll",
  ozayd: "ozayd",
  hanibalhunter: "hanibalhunter",
  warriorking: "warriorking",
  zoxanxx: "zoxanxx",
  sassy: "sassy",
  sssy: "sassy",
  sassyzzz: "sassy",
  magic: "magic",
  mgic: "magic",
};

export function canonicalMemberKey(name: string): string {
  const stripped = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff\u0600-\u06ff]+/g, "")
    .toLowerCase();
  return ALLIANCE_NAME_ALIASES[stripped] ?? stripped;
}

export interface MemberWeekHistoryPoint {
  weekId: string;
  weekLabel: string;
  range: string;
  rank: number | null;
  total: number | null;
  scores: number[] | null;
}

export function getMemberHistory(
  payload: AllianceWeeksPayload,
  memberName: string,
): MemberWeekHistoryPoint[] {
  const targetKey = canonicalMemberKey(memberName);
  return payload.weeks.map((wk) => {
    const hit = wk.rows.find((r) => canonicalMemberKey(r.name) === targetKey);
    return {
      weekId: wk.id,
      weekLabel: wk.label,
      range: wk.range,
      rank: hit ? hit.rank : null,
      total: hit ? hit.total : null,
      scores: hit ? hit.scores : null,
    };
  });
}

export function formatScore(value: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatCompactScore(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(Math.round(value));
}

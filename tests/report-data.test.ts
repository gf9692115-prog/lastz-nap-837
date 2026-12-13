import { describe, expect, it } from "vitest";

import {
  canonicalMemberKey,
  computeDailyStats,
  getAllianceWeeksData,
  getCapitalWarData,
  getMemberHistory,
} from "../lib/report-data";

describe("report-data", () => {
  it("loads all 100 verified Capital War rows and 34 Server 837 players across 6 alliances", () => {
    const cw = getCapitalWarData("837");
    expect(cw.rows).toHaveLength(100);
    expect(cw.focusRows).toHaveLength(34);
    expect(cw.alliances).toHaveLength(6);
    expect(cw.alliances[0]?.alliance).toBe("L0LZ");
    expect(cw.alliances[0]?.members).toHaveLength(14);
    expect(cw.comparisons).toHaveLength(11);
    for (let i = 0; i < cw.rows.length - 1; i += 1) {
      expect(cw.rows[i]!.score).toBeGreaterThanOrEqual(cw.rows[i + 1]!.score);
    }
  });

  it("loads Alliance War weekly data and computes daily stats cleanly", () => {
    const data = getAllianceWeeksData();
    expect(data.weeks.length).toBeGreaterThanOrEqual(2);
    const latest = data.weeks[data.weeks.length - 1]!;
    const stats = computeDailyStats(latest, data.days);
    expect(stats).toHaveLength(data.days.length + 1);
    expect(stats[stats.length - 1]?.isWeekTotal).toBe(true);
    expect(stats[stats.length - 1]?.total).toBeGreaterThan(0);

    // Verify Week 1..4 are all preserved and member history matches across weeks
    expect(data.weeks.map((w) => w.id)).toEqual(["week1", "week2", "week3", "week4"]);
    expect(canonicalMemberKey("S E M P A K")).toBe(canonicalMemberKey("SEMPAK"));
    expect(canonicalMemberKey("Ch£f")).toBe(canonicalMemberKey("Chff"));
    expect(canonicalMemberKey("MΔGIC")).toBe(canonicalMemberKey("MAGIC"));
    expect(canonicalMemberKey("SΛSSY")).toBe(canonicalMemberKey("SASSY"));
    const hist = getMemberHistory(data, "issahall09");
    expect(hist).toHaveLength(4);
    expect(hist.every((h) => h.rank === 1 && (h.total ?? 0) > 0)).toBe(true);
  });
});

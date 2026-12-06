import { describe, expect, it } from "vitest";

import {
  computeDailyStats,
  getAllianceWeeksData,
  getCapitalWarData,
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
  });
});

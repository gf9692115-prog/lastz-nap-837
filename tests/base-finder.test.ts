import { describe, expect, it } from "vitest";

import {
  buildBasesCsv,
  classifyShield,
  formatRelativeAge,
  getBaseSnapshotsManifest,
  searchAndFilterBases,
  type BaseRecord,
} from "../lib/base-finder";

const SAMPLE_BASES: BaseRecord[] = [
  {
    id: 1,
    u: 101,
    x: 510,
    y: 520,
    n: "Rain357",
    a: "L0LZ",
    l: 30,
    o: "10001",
    p: 0,
    s: 1797000000,
  },
  {
    id: 2,
    u: 102,
    x: 540,
    y: 530,
    n: "Drakiuus",
    a: "L0LZ",
    l: 29,
    o: "10002",
    p: 1797010800, // +3h shielded at now=1797000000
    s: 1797000000,
  },
  {
    id: 3,
    u: 103,
    x: 525,
    y: 515,
    n: "ShadowWolf",
    a: "olok",
    l: 24,
    o: "10003",
    p: 1796992800, // dropped 2h ago
    s: 1797000000,
  },
  {
    id: 4,
    u: 104,
    x: 900,
    y: 900,
    n: "FarTarget",
    a: "olok",
    l: 18,
    o: "10004",
    p: 0,
    s: 1797000000,
  },
];

describe("base-finder", () => {
  const now = 1797000000;

  it("loads static server base snapshots manifest", () => {
    const manifest = getBaseSnapshotsManifest();
    expect(manifest.servers.length).toBeGreaterThanOrEqual(1);
    expect(manifest.servers[0]?.hqCount).toBeGreaterThan(0);
  });

  it("supports fuzzy, typo-tolerant, and multi-word base search", () => {
    const exact = searchAndFilterBases(SAMPLE_BASES, { query: "Rain357", nowSec: now });
    expect(exact[0]?.item.n).toBe("Rain357");

    const typo = searchAndFilterBases(SAMPLE_BASES, { query: "Drakius", nowSec: now });
    expect(typo[0]?.item.n).toBe("Drakiuus");

    const multi = searchAndFilterBases(SAMPLE_BASES, { query: "olok shadow", nowSec: now });
    expect(multi).toHaveLength(1);
    expect(multi[0]?.item.n).toBe("ShadowWolf");
  });

  it("classifies shields and finds nearby unshielded farms sorted by distance", () => {
    expect(classifyShield(1797010800, now).state).toBe("shielded");
    expect(classifyShield(1796992800, now).state).toBe("expired24");
    expect(classifyShield(0, now).state).toBe("none");

    const farms = searchAndFilterBases(SAMPLE_BASES, {
      kind: "farm",
      centerX: 500,
      centerY: 500,
      radius: 100,
      nowSec: now,
    });
    // Rain357 (dist ~22.4) and ShadowWolf (dist ~29.2); Drakiuus is shielded, FarTarget is outside radius
    expect(farms.map((f) => f.item.n)).toEqual(["Rain357", "ShadowWolf"]);
  });

  it("exports 100% English CSV with expected headers", () => {
    const res = searchAndFilterBases(SAMPLE_BASES, { query: "Rain357", nowSec: now });
    const csv = buildBasesCsv(res, 837, now);
    expect(csv).toContain("Server,X,Y,Player,Alliance,HQ Level,Shield Status,Owner UID,Last Seen (UTC)");
    expect(csv).toContain("837,510,520,Rain357,L0LZ,30,No Shield,10001");
  });

  it("classifies snapshot freshness accurately", () => {
    expect(formatRelativeAge(now - 1800, now)).toEqual({ label: "30m ago", level: "fresh" });
    expect(formatRelativeAge(now - 20 * 3600, now)).toEqual({ label: "20h 0m ago", level: "aging" });
    expect(formatRelativeAge(now - 50 * 3600, now)).toEqual({ label: "2d 2h ago", level: "stale" });
  });
});

import { describe, expect, it } from "vitest";
import { launchDividendPct, seedFromFirstBuy, trackDividends } from "@/lib/dividends/track";

describe("launchDividendPct", () => {
  it("reads reinvested dividends since launch from the multiplier, but not when it includes a split", () => {
    expect(launchDividendPct(1.0038023030588032)).toBeCloseTo(0.38, 2);
    expect(launchDividendPct(1)).toBe(0);
    expect(launchDividendPct(4)).toBeNull(); // CrowdStrike: a 4:1 split
    expect(launchDividendPct(0.5)).toBeNull();
  });
});

describe("seedFromFirstBuy", () => {
  const rec = { m: 1.0038, raw: "1", shares: 0, since: 1000 };
  it("starts at the first visible buy when the multiplier hasn't changed since", () => {
    expect(seedFromFirstBuy(rec, 500, 400).since).toBe(500);
  });
  it("keeps the device start when the chain can't prove it", () => {
    expect(seedFromFirstBuy(rec, 500, 600)).toBe(rec); // changed after the buy: a dividend we can't size
    expect(seedFromFirstBuy(rec, 500, null)).toBe(rec);
    expect(seedFromFirstBuy(rec, null, 400)).toBe(rec);
    expect(seedFromFirstBuy({ ...rec, shares: 0.1 }, 500, 400).shares).toBe(0.1);
    expect(seedFromFirstBuy(rec, 2000, 400)).toBe(rec);
  });
});

describe("trackDividends", () => {
  it("starts at zero, then accrues raw × the multiplier rise as reinvested shares", () => {
    const start = trackDividends(undefined, 1.001, "1000000", 8, 5);
    expect(start).toEqual({ m: 1.001, raw: "1000000", shares: 0, since: 5 });
    const next = trackDividends(start, 1.003, "1000000", 8, 9); // 0.01 shares held, +0.002 multiplier
    expect(next.shares).toBeCloseTo(0.00002, 12);
    expect(next.since).toBe(5);
  });
  it("accrues on the amount held before the change, and ignores splits and falls", () => {
    const base = { m: 1, raw: "100000000", shares: 0, since: 0 }; // 1 share
    expect(trackDividends(base, 1.01, "0", 8, 1).shares).toBeCloseTo(0.01, 12); // sold after the dividend
    expect(trackDividends(base, 10, "100000000", 8, 1).shares).toBe(0); // 10:1 split, not a dividend
    expect(trackDividends(base, 0.99, "100000000", 8, 1).shares).toBe(0);
  });
});

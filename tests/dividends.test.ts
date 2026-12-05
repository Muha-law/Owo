import { describe, expect, it } from "vitest";
import { trackDividends } from "@/lib/dividends/track";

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

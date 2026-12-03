import { describe, expect, it } from "vitest";
import { checkFairPrice } from "@/lib/fairprice/check";
import { describeDiff } from "@/components/asset/FairPriceCard";

const status = (x: number | null, rwa: number | null) => checkFairPrice(x, rwa).status;

describe("checkFairPrice", () => {
  it("passes below 0.5%", () => {
    expect(status(100.49, 100)).toBe("passed");
    expect(status(99.51, 100)).toBe("passed");
    expect(status(100, 100)).toBe("passed");
  });

  it("treats exactly 0.5% as a small premium/discount, not a pass", () => {
    expect(status(100.5, 100)).toBe("small_premium");
    expect(status(99.5, 100)).toBe("small_discount");
  });

  it("treats exactly 1.5% as small, and anything over as off", () => {
    expect(status(101.5, 100)).toBe("small_premium");
    expect(status(98.5, 100)).toBe("small_discount");
    expect(status(101.51, 100)).toBe("off");
    expect(status(98.49, 100)).toBe("off");
  });

  it("is not fooled by float noise at the boundaries", () => {
    // 351.14 * 1.005 = 352.8957 in decimal, but not exactly in binary.
    expect(status(351.14 * 1.005, 351.14)).toBe("small_premium");
    expect(checkFairPrice(351.14 * 1.005, 351.14).diffPct).toBe(0.5);
  });

  it("computes diffPct as (xstock - rwa) / rwa * 100 with a direction", () => {
    expect(checkFairPrice(351.86, 351.14)).toEqual({ status: "passed", diffPct: 0.205, direction: "above" });
    expect(checkFairPrice(98, 100)).toEqual({ status: "off", diffPct: -2, direction: "below" });
  });

  it("never passes when a price is missing or unusable", () => {
    for (const [x, r] of [
      [351.86, null],
      [null, 351.14],
      [351.86, 0],
      [351.86, Number.NaN],
      [-1, 351.14],
    ] as const) {
      expect(checkFairPrice(x, r)).toEqual({ status: "unverified", diffPct: null, direction: null });
    }
  });
});

describe("describeDiff", () => {
  it("formats the card's third number", () => {
    expect(describeDiff(0.205)).toBe("0.2% above");
    expect(describeDiff(-0.04)).toBe("0.04% below");
    expect(describeDiff(0)).toBe("same as market average");
    expect(describeDiff(null)).toBeNull();
  });
});

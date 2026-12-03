/** |diff| below `passedBelowPct` passes; up to and including `smallUpToPct` is a small premium/discount; above is off. */
export const FAIR_PRICE_THRESHOLDS = { passedBelowPct: 0.5, smallUpToPct: 1.5 } as const;

export type FairPriceStatus = "passed" | "small_premium" | "small_discount" | "off" | "unverified";

export interface FairPriceResult {
  status: FairPriceStatus;
  /** (xstock - rwa) / rwa * 100, rounded to 4 dp; null when unverified. */
  diffPct: number | null;
  direction: "above" | "below" | "equal" | null;
}

const usable = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

export function checkFairPrice(xstockPrice: number | null | undefined, rwaPrice: number | null | undefined): FairPriceResult {
  if (!usable(xstockPrice) || !usable(rwaPrice)) return { status: "unverified", diffPct: null, direction: null };

  // Rounding stops float noise (e.g. 0.50000000001) from flipping a result at the exact thresholds.
  const diffPct = Math.round(((xstockPrice - rwaPrice) / rwaPrice) * 100 * 1e4) / 1e4;
  const abs = Math.abs(diffPct);
  const direction = diffPct > 0 ? "above" : diffPct < 0 ? "below" : "equal";

  if (abs < FAIR_PRICE_THRESHOLDS.passedBelowPct) return { status: "passed", diffPct, direction };
  if (abs <= FAIR_PRICE_THRESHOLDS.smallUpToPct) {
    return { status: diffPct > 0 ? "small_premium" : "small_discount", diffPct, direction };
  }
  return { status: "off", diffPct, direction };
}

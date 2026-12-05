import type { PricePoint } from "@/lib/portfolio/value";

const WEEK_MS = 7 * 86_400_000;

export interface RecapHolding {
  id: string;
  name: string;
  /** Shares (or dollars, for USDC) held now. */
  amount: number;
  /** Price over the past week ([ms, USD]); USDC can pass a flat series. */
  prices: PricePoint[];
  /** Dividend shares added by a multiplier change inside the window (0 if none or not provable). */
  dividendShares: number;
}

export interface RecapInput {
  now: number;
  /** Oldest Activity item, when the whole history was read; null when unknown or older. */
  joinedAt: number | null;
  holdings: RecapHolding[];
  earnUsd: number;
  aprPercent: number | null;
  /** Naira per dollar ([ms, NGN]) covering the window. */
  rates: [number, number][];
  /** Activity times of buys and sells. */
  tradeTimes: number[];
}

export interface Recap {
  start: number;
  sinceJoined: boolean;
  /** Today's holdings (+ Earn) priced at the start of the window vs now: not a return on past trades. */
  portfolioPct: number | null;
  driver: { id: string; name: string; pct: number; usd: number } | null;
  valueUsd: number;
  /** Naira's move against the dollar (negative: it weakened). */
  nairaPct: number | null;
  /** Naira change in value of today's dollars from the rate move alone (positive when the naira weakened). */
  nairaGain: number | null;
  /** APR-based estimate for the window, not a measured figure. */
  earnEstimateUsd: number | null;
  dividendsUsd: number;
  trades: number;
}

/** Last point at or before `t`, else the first point. */
function at<T extends [number, number]>(points: T[], t: number): number | null {
  if (!points.length) return null;
  let v = points[0][1];
  for (const [pt, pv] of points) if (pt <= t) v = pv;
  return v;
}

/** owó Weekly: the past 7 days (or since joining, if sooner) from real prices, rates and Activity. */
export function weeklyRecap(i: RecapInput): Recap {
  const sinceJoined = i.joinedAt !== null && i.joinedAt > i.now - WEEK_MS;
  const start = sinceJoined ? i.joinedAt! : i.now - WEEK_MS;

  let then = i.earnUsd;
  let nowUsd = i.earnUsd;
  let driver: Recap["driver"] = null;
  let dividendsUsd = 0;
  for (const h of i.holdings) {
    const p0 = at(h.prices, start);
    const p1 = h.prices.at(-1)?.[1] ?? null;
    if (p0 === null || p1 === null) continue;
    then += h.amount * p0;
    nowUsd += h.amount * p1;
    const usd = h.amount * (p1 - p0);
    if (h.id !== "usdc" && (!driver || Math.abs(usd) > Math.abs(driver.usd))) driver = { id: h.id, name: h.name, usd, pct: (p1 / p0 - 1) * 100 };
    dividendsUsd += h.dividendShares * p1;
  }
  if (driver && Math.abs(driver.usd) < 0.005) driver = null;

  const r0 = at(i.rates, start);
  const r1 = i.rates.at(-1)?.[1] ?? null;
  const days = (i.now - start) / 86_400_000;
  return {
    start,
    sinceJoined,
    portfolioPct: then > 0 ? (nowUsd / then - 1) * 100 : null,
    driver,
    valueUsd: nowUsd,
    nairaPct: r0 && r1 ? (r0 / r1 - 1) * 100 : null,
    nairaGain: r0 && r1 ? nowUsd * (r1 - r0) : null,
    earnEstimateUsd: i.earnUsd > 0 && i.aprPercent !== null ? (i.earnUsd * i.aprPercent * days) / 36_500 : null,
    dividendsUsd,
    trades: i.tradeTimes.filter((t) => t >= start && t <= i.now).length,
  };
}

/** Dividend shares from a multiplier change inside [start, now], if the holding was there before it (else 0). */
export function dividendSharesInWindow(
  u: { raw: string; decimals: number; multiplier: number; multiplierSince: number | null; previousMultiplier: number | null },
  start: number,
  firstBuy: number | null,
): number {
  if (u.multiplierSince === null || u.previousMultiplier === null || u.multiplierSince < start) return 0;
  if (firstBuy !== null && firstBuy > u.multiplierSince) return 0; // bought after the dividend
  const step = u.multiplier / u.previousMultiplier - 1;
  if (step <= 0 || step > 0.05) return 0; // a split, not a dividend
  return (Number(u.raw) / 10 ** u.decimals) * (u.multiplier - u.previousMultiplier);
}

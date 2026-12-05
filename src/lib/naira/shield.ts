/** [unix ms, naira per dollar] */
export type RatePoint = [number, number];

export interface Shield {
  rateThen: number;
  rateNow: number;
  /** Today's dollar value in naira at today's rate, and the same dollars at the rate on the funding date. */
  ngnNow: number;
  ngnThen: number;
  /** How the naira moved against the dollar: negative when it weakened (each naira buys fewer dollars). */
  nairaChangePct: number;
  /** The rate series from the funding date on, for the chart. */
  since: RatePoint[];
}

/**
 * Naira Shield: the same dollars priced in naira on the first funding date and today, from CoinGecko's USDC-in-NGN
 * series. The rate "then" is the last point at or before funding (or the first point, if the series starts after).
 */
export function nairaShield(points: RatePoint[], fundedAt: number, valueUsd: number): Shield | null {
  if (points.length < 2 || valueUsd <= 0) return null;
  const before = points.filter(([t]) => t <= fundedAt);
  const then = before.at(-1) ?? points[0];
  const rateNow = points[points.length - 1][1];
  return {
    rateThen: then[1],
    rateNow,
    ngnNow: valueUsd * rateNow,
    ngnThen: valueUsd * then[1],
    nairaChangePct: (then[1] / rateNow - 1) * 100,
    since: points.filter(([t]) => t >= then[0]),
  };
}

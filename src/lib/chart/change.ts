export interface RangeChange {
  abs: number;
  pct: number;
}

/** Change from the first to the last point of a [timestamp, price][] series. */
export function rangeChange(prices: readonly (readonly [number, number])[]): RangeChange | null {
  if (prices.length < 2) return null;
  const first = prices[0][1];
  const last = prices[prices.length - 1][1];
  if (!(first > 0) || !Number.isFinite(last)) return null;
  return { abs: last - first, pct: ((last - first) / first) * 100 };
}

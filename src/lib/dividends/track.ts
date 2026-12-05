/**
 * Dividends from xStocks' Token-2022 scaled UI multiplier: dividends are paid by raising the multiplier, so the
 * same raw amount shows as more shares (reinvested). The chain keeps only the current and next multiplier, and
 * transaction balances don't record it (checked 2026-12-05), so history can't be rebuilt: we track from the first
 * time this device sees a holding.
 */
export interface DividendBase {
  /** Multiplier and raw amount when last seen. */
  m: number;
  raw: string;
  /** Reinvested dividend shares accrued since tracking began (UI units). */
  shares: number;
  /** When tracking began, ms. */
  since: number;
}

/** A per-step rise above this isn't a dividend (a split or other corporate action): no accrual, new baseline. */
const MAX_DIVIDEND_STEP = 0.05;

/** Advances one holding's record to the current multiplier and amount. */
export function trackDividends(prev: DividendBase | undefined, m: number, raw: string, decimals: number, now: number): DividendBase {
  if (!prev) return { m, raw, shares: 0, since: now };
  const step = m / prev.m - 1;
  const accrued = step > 0 && step <= MAX_DIVIDEND_STEP ? (Number(prev.raw) / 10 ** decimals) * (m - prev.m) : 0;
  return { m, raw, shares: prev.shares + accrued, since: prev.since };
}

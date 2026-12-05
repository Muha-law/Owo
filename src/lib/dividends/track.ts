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

/**
 * Dividends reinvested since the token launched, in %, from its current multiplier (xStocks start at 1.0).
 * Null when the multiplier also reflects a split (4 for a 4:1 split; below 1 for a reverse split): the dividend part
 * can't be separated then.
 */
export function launchDividendPct(multiplier: number): number | null {
  return multiplier >= 1 && multiplier < 1.2 ? (multiplier - 1) * 100 : null;
}

/**
 * Moves the start back to the user's first visible buy when the chain proves no dividend since: the current
 * multiplier took effect at or before that buy. Only while nothing has accrued, and only ever earlier.
 */
export function seedFromFirstBuy(rec: DividendBase, firstBuy: number | null, multiplierSince: number | null): DividendBase {
  if (firstBuy === null || multiplierSince === null || rec.shares !== 0 || multiplierSince > firstBuy || firstBuy >= rec.since) return rec;
  return { ...rec, since: firstBuy };
}

/** Advances one holding's record to the current multiplier and amount. */
export function trackDividends(prev: DividendBase | undefined, m: number, raw: string, decimals: number, now: number): DividendBase {
  if (!prev) return { m, raw, shares: 0, since: now };
  const step = m / prev.m - 1;
  const accrued = step > 0 && step <= MAX_DIVIDEND_STEP ? (Number(prev.raw) / 10 ** decimals) * (m - prev.m) : 0;
  return { m, raw, shares: prev.shares + accrued, since: prev.since };
}

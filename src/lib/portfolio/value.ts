import type { AssetWithQuote } from "@/lib/assets/quotes";

/** Balances by registry asset id, in UI units (Token-2022 scaled amounts already applied by the RPC). */
export type Balances = Record<string, number>;

export interface Holding {
  asset: AssetWithQuote;
  amount: number;
  valueUsd: number | null;
  valueNgn: number | null;
  /** USD change over 24h, from the asset's 24h % change. Null when CoinGecko gave no change. */
  change24hUsd: number | null;
}

export interface PortfolioTotals {
  valueUsd: number;
  valueNgn: number;
  change24hUsd: number;
  /** Null when there is nothing to compare against (empty or unpriced portfolio). */
  change24hPct: number | null;
  /** Holdings left out of the totals because CoinGecko had no price for them. */
  unpriced: number;
}

/** Value now and 24h ago: previous = value / (1 + pct/100), so change = value - previous. */
function change24h(valueUsd: number | null, pct: number | null): number | null {
  if (valueUsd === null || pct === null || pct <= -100) return null;
  return valueUsd - valueUsd / (1 + pct / 100);
}

export function valueHoldings(balances: Balances, assets: AssetWithQuote[]): Holding[] {
  return assets
    .filter((a) => (balances[a.id] ?? 0) > 0)
    .map((asset) => {
      const amount = balances[asset.id];
      const { priceUsd, priceNgn, change24hPct } = asset.quote;
      const valueUsd = priceUsd === null ? null : amount * priceUsd;
      return {
        asset,
        amount,
        valueUsd,
        valueNgn: priceNgn === null ? null : amount * priceNgn,
        change24hUsd: change24h(valueUsd, change24hPct),
      };
    })
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
}

/**
 * Totals and the portfolio's 24h change. A holding with no 24h % counts as unchanged (its value is in
 * both today's and yesterday's total), which keeps the % honest rather than skipping it.
 */
export function portfolioTotals(holdings: Holding[]): PortfolioTotals {
  let valueUsd = 0;
  let valueNgn = 0;
  let change24hUsd = 0;
  let unpriced = 0;
  for (const h of holdings) {
    if (h.valueUsd === null) {
      unpriced++;
      continue;
    }
    valueUsd += h.valueUsd;
    valueNgn += h.valueNgn ?? 0;
    change24hUsd += h.change24hUsd ?? 0;
  }
  const previous = valueUsd - change24hUsd;
  return { valueUsd, valueNgn, change24hUsd, change24hPct: previous > 0 ? (change24hUsd / previous) * 100 : null, unpriced };
}

/** Adds USDC in Earn (dollars, no 24h move) to the totals; naira at USDC's NGN price, else the portfolio's own rate. */
export function addEarn(t: PortfolioTotals, earnUsd: number, usdcNgn: number | null): PortfolioTotals {
  if (earnUsd <= 0) return t;
  const ngnPerUsd = usdcNgn ?? (t.valueUsd > 0 ? t.valueNgn / t.valueUsd : 0);
  const valueUsd = t.valueUsd + earnUsd;
  const previous = valueUsd - t.change24hUsd;
  return { ...t, valueUsd, valueNgn: t.valueNgn + earnUsd * ngnPerUsd, change24hPct: previous > 0 ? (t.change24hUsd / previous) * 100 : null };
}

export type PricePoint = [number, number]; // [unix ms, USD]

/**
 * What today's holdings would have been worth over the chart window (not real past performance).
 * Each asset's series has its own timestamps, so values go on a shared grid over the window every series
 * covers (a younger asset's history isn't invented), carrying the last known price forward.
 */
export function holdingsHistory(series: { amount: number; prices: PricePoint[] }[], points = 60): PricePoint[] {
  const usable = series.filter((s) => s.prices.length > 0);
  if (!usable.length) return [];
  const start = Math.max(...usable.map((s) => s.prices[0][0]));
  const end = Math.max(...usable.map((s) => s.prices[s.prices.length - 1][0]));
  const steps = end > start ? points - 1 : 0;
  const cursors = usable.map(() => 0);
  const out: PricePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = steps ? start + ((end - start) * i) / steps : start;
    let total = 0;
    usable.forEach((s, k) => {
      while (cursors[k] + 1 < s.prices.length && s.prices[cursors[k] + 1][0] <= t) cursors[k]++;
      total += s.amount * s.prices[cursors[k]][1];
    });
    out.push([t, total]);
  }
  return out;
}

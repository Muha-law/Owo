import type { RwaTicker } from "@/lib/coingecko/types";

/** Below this much 24h volume from other issuers, their average is too thin to trust; use the all-issuer one. */
export const MIN_OTHER_ISSUER_VOLUME_USD = 50_000;

export interface IssuerAverage {
  priceUsd: number;
  volumeUsd: number;
  lastTradedAt: string | null;
}

const usable = (t: RwaTicker) =>
  !t.is_anomaly && !t.is_stale && (t.converted_last.usd ?? 0) > 0 && (t.converted_volume.usd ?? 0) > 0;

/**
 * Volume-weighted price of every token tracking the RWA except `excluded` (our issuer's tokens),
 * so the fair price check compares against other issuers and not ourselves. Null when too thin.
 */
export function otherIssuersAverage(tickers: RwaTicker[], excluded: ReadonlySet<string>): IssuerAverage | null {
  const others = tickers.filter((t) => usable(t) && !excluded.has(t.coin_id));
  const volumeUsd = others.reduce((sum, t) => sum + t.converted_volume.usd!, 0);
  if (volumeUsd < MIN_OTHER_ISSUER_VOLUME_USD) return null;
  const weighted = others.reduce((sum, t) => sum + t.converted_last.usd! * t.converted_volume.usd!, 0);
  const lastTradedAt = others.map((t) => t.last_traded_at).filter((d): d is string => !!d).sort().at(-1) ?? null;
  return { priceUsd: Math.round((weighted / volumeUsd) * 1e6) / 1e6, volumeUsd, lastTradedAt };
}

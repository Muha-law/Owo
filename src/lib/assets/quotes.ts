import { getSimplePrices } from "@/lib/coingecko/prices";
import type { SimplePriceResponse } from "@/lib/coingecko/types";
import { REGISTRY, type Asset } from "./registry";

export interface Quote {
  priceUsd: number | null;
  priceNgn: number | null;
  /** 24h change of the USD price, in percent. */
  change24hPct: number | null;
  lastUpdatedAt: string | null;
}

export type AssetWithQuote = Asset & { quote: Quote };

/** A row of /api/assets: listed = on Explore and buyable; unlisted ones are known so holdings still show. */
export type CatalogRow = AssetWithQuote & { listed: boolean; liquidityLabel: "Deep" | "Okay" | "Thin" | null; volume24hUsd: number | null };

/** Missing fields stay null: we never fill in a price CoinGecko did not give us. */
export function toQuote(entry: SimplePriceResponse[string] | undefined): Quote {
  return {
    priceUsd: entry?.usd ?? null,
    priceNgn: entry?.ngn ?? null,
    change24hPct: entry?.usd_24h_change ?? null,
    lastUpdatedAt: entry?.last_updated_at ? new Date(entry.last_updated_at * 1000).toISOString() : null,
  };
}

/** One /simple/price call; registry ids are always included, so single-asset callers share one cache entry. */
export async function getQuotes(assets: readonly Asset[] = REGISTRY): Promise<AssetWithQuote[]> {
  const ids = new Set([...REGISTRY, ...assets].map((a) => a.coingeckoId));
  const prices = await getSimplePrices([...ids]);
  return assets.map((a) => ({ ...a, quote: toQuote(prices[a.coingeckoId]) }));
}

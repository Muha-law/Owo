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

/** Missing fields stay null: we never fill in a price CoinGecko did not give us. */
export function toQuote(entry: SimplePriceResponse[string] | undefined): Quote {
  return {
    priceUsd: entry?.usd ?? null,
    priceNgn: entry?.ngn ?? null,
    change24hPct: entry?.usd_24h_change ?? null,
    lastUpdatedAt: entry?.last_updated_at ? new Date(entry.last_updated_at * 1000).toISOString() : null,
  };
}

/** One /simple/price call for the whole registry, so every caller shares one cache entry. */
export async function getQuotes(assets: readonly Asset[] = REGISTRY): Promise<AssetWithQuote[]> {
  const prices = await getSimplePrices(REGISTRY.map((a) => a.coingeckoId));
  return assets.map((a) => ({ ...a, quote: toQuote(prices[a.coingeckoId]) }));
}

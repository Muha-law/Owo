import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";

import type { CoinMarket } from "./types";

/** CoinGecko category id for Backed's xStocks (also exists: "tokenized-stock", wider, all issuers). */
export const XSTOCKS_CATEGORY = "xstocks-ecosystem";

interface MarketsQuery {
  vsCurrency: "usd" | "ngn";
  ids?: string[];
  category?: string;
  perPage?: number;
}

export function getCoinMarkets(query: MarketsQuery, opts: CallOptions = {}): Promise<CoinMarket[]> {
  return cgGet<CoinMarket[]>(
    "/coins/markets",
    {
      vs_currency: query.vsCurrency,
      ids: query.ids?.join(","),
      category: query.category,
      per_page: query.perPage ?? 250,
      price_change_percentage: "24h",
    },
    { ...opts, ttlMs: TTL.price },
  );
}

/** Logo URL per CoinGecko id (the `image` field of /coins/markets), held for the 1h metadata TTL. */
export async function getCoinImages(ids: string[], opts: CallOptions = {}): Promise<Record<string, string>> {
  const markets = await cgGet<CoinMarket[]>(
    "/coins/markets",
    { vs_currency: "usd", ids: ids.join(","), per_page: 250 },
    { ...opts, ttlMs: TTL.metadata },
  );
  return Object.fromEntries(markets.filter((m) => m.image).map((m) => [m.id, m.image]));
}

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

export const IMAGE_PAGE = 100;

/**
 * Logo URL per CoinGecko id (the `image` field of /coins/markets), held for the 1h metadata TTL. Asked in pages of
 * 100 ids; a failed page is logged (kind, status, CoinGecko's message: never the key) and the others still count.
 * Throws only when every page failed.
 */
export async function getCoinImages(ids: string[], opts: CallOptions = {}): Promise<Record<string, string>> {
  const pages: string[][] = [];
  for (let i = 0; i < ids.length; i += IMAGE_PAGE) pages.push(ids.slice(i, i + IMAGE_PAGE));
  const results = await Promise.allSettled(
    pages.map((page) =>
      cgGet<CoinMarket[]>("/coins/markets", { vs_currency: "usd", ids: page.join(","), per_page: IMAGE_PAGE }, { ...opts, ttlMs: TTL.metadata }),
    ),
  );
  const failed = results.filter((r) => r.status === "rejected");
  for (const f of failed) {
    const e = f.reason as { kind?: string; status?: number; message?: string };
    console.error("[logos] /coins/markets page failed:", e?.kind ?? "error", e?.status ?? "-", e?.message ?? String(f.reason));
  }
  if (pages.length && failed.length === pages.length) throw (failed[0] as PromiseRejectedResult).reason;
  return Object.fromEntries(
    results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((m) => m.image).map((m) => [m.id, m.image]),
  );
}

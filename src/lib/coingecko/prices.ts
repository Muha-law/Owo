import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";
import type { SimplePriceResponse } from "./types";



/** USD and NGN price, 24h change and last update for many coins in one call. */
export function getSimplePrices(ids: string[], opts: CallOptions = {}): Promise<SimplePriceResponse> {
  return cgGet<SimplePriceResponse>(
    "/simple/price",
    {
      ids: [...ids].sort().join(","), // sorted so the cache key is stable
      vs_currencies: "usd,ngn",
      include_24hr_change: true,
      include_last_updated_at: true,
    },
    { ...opts, ttlMs: TTL.price },
  );
}

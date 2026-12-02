import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";

import type { RwaAssetType, RwaDetail, RwaListItem, RwaMarket } from "./types";

// RWA market data is the aggregated onchain market across all issuers, USD only.
// It is a reference for the underlying asset, not the price of the Solana token we trade.

export function getRwaList(opts: CallOptions = {}): Promise<RwaListItem[]> {
  return cgGet<RwaListItem[]>("/rwas/list", {}, { ...opts, ttlMs: TTL.metadata });
}

export function getRwaMarkets(
  query: { ids?: string[]; assetType?: RwaAssetType } = {},
  opts: CallOptions = {},
): Promise<RwaMarket[]> {
  return cgGet<RwaMarket[]>(
    "/rwas/markets",
    { ids: query.ids?.join(","), asset_type: query.assetType, per_page: 250 },
    { ...opts, ttlMs: TTL.price },
  );
}

export function getRwa(id: string, opts: CallOptions = {}): Promise<RwaDetail> {
  return cgGet<RwaDetail>(`/rwas/${encodeURIComponent(id)}`, {}, { ...opts, ttlMs: TTL.metadata });
}

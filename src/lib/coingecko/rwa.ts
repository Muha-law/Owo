import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";

import type { RwaAssetType, RwaDetail, RwaIssuerListItem, RwaListItem, RwaMarket, RwaTickersResponse } from "./types";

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

export function getRwaIssuers(opts: CallOptions = {}): Promise<RwaIssuerListItem[]> {
  return cgGet<RwaIssuerListItem[]>("/rwas/issuers/list", {}, { ...opts, ttlMs: TTL.metadata });
}

/** Issuer detail. `tokens` lists every token the issuer has on every chain (900+ for xStocks). */
export function getRwaIssuer(id: string, opts: CallOptions = {}): Promise<{ id: string; name: string; tokens: { id: string }[] }> {
  return cgGet(`/rwas/issuers/${encodeURIComponent(id)}`, {}, { ...opts, ttlMs: TTL.metadata });
}

/**
 * Markets of every issuer's token for one RWA (Basic plan and above; Demo keys get an error).
 * shortcut: first page only (100 tickers, sorted by volume), which covers nearly all volume; page through if that changes.
 */
export function getRwaTickers(id: string, opts: CallOptions = {}): Promise<RwaTickersResponse> {
  return cgGet<RwaTickersResponse>(`/rwas/${encodeURIComponent(id)}/tickers`, { order: "volume_desc" }, { ...opts, ttlMs: TTL.price });
}

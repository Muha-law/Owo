import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";

import type { CoinDetail } from "./types";

/** Metadata only: platforms (mint addresses), categories, images. */
export function getCoinDetail(id: string, opts: CallOptions = {}): Promise<CoinDetail> {
  return cgGet<CoinDetail>(
    `/coins/${encodeURIComponent(id)}`,
    { localization: false, tickers: false, market_data: false, community_data: false, developer_data: false },
    { ...opts, ttlMs: TTL.metadata },
  );
}

export function solanaMintOf(detail: CoinDetail): string | undefined {
  return detail.platforms.solana || undefined;
}

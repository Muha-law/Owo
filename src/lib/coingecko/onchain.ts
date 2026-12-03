import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";
import type { OnchainPoolsResponse } from "./types";

/** Top pools (up to 20, page 1) for a token on a network, with DEX names in `included`. */
export function getTokenPools(network: string, address: string, opts: CallOptions = {}): Promise<OnchainPoolsResponse> {
  return cgGet<OnchainPoolsResponse>(
    `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/pools`,
    { include: "dex" },
    { ...opts, ttlMs: TTL.chart }, // liquidity moves slowly; 5 min is plenty
  );
}

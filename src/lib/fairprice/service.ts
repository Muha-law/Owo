import { getQuotes } from "@/lib/assets/quotes";
import { REGISTRY, type Asset } from "@/lib/assets/registry";
import { getRwaMarkets } from "@/lib/coingecko/rwa";
import type { RwaMarket } from "@/lib/coingecko/types";
import { checkFairPrice } from "./check";

/** All registry RWA ids, sorted, so every asset shares one cached /rwas/markets call. */
const RWA_IDS = REGISTRY.flatMap((a) => (a.rwaId ? [a.rwaId] : [])).sort();

/** Never throws: a failed RWA call means "can't verify", not a page error. */
export async function getRwaReferences(): Promise<RwaMarket[] | null> {
  try {
    return await getRwaMarkets({ ids: RWA_IDS });
  } catch (err) {
    console.error("[fairprice] RWA markets unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function getFairPrice(asset: Asset) {
  const [[{ quote }], rwas] = await Promise.all([getQuotes([asset]), asset.rwaId ? getRwaReferences() : null]);
  const rwa = rwas?.find((r) => r.id === asset.rwaId);
  const rwaPrice = rwa?.tokenized_market_data.current_price ?? null;
  return {
    id: asset.id,
    xstock: { coingeckoId: asset.coingeckoId, priceUsd: quote.priceUsd, lastUpdatedAt: quote.lastUpdatedAt },
    reference: asset.rwaId
      ? { rwaId: asset.rwaId, priceUsd: rwaPrice, lastUpdatedAt: rwa?.tokenized_market_data.last_updated ?? null }
      : null,
    result: checkFairPrice(quote.priceUsd, rwaPrice),
  };
}

export type FairPrice = Awaited<ReturnType<typeof getFairPrice>>;

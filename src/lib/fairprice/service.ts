import { getQuotes } from "@/lib/assets/quotes";
import { REGISTRY, findAsset, type Asset } from "@/lib/assets/registry";
import { coinGeckoConfig } from "@/lib/config/env";
import { getRwaIssuer, getRwaMarkets, getRwaTickers } from "@/lib/coingecko/rwa";
import type { RwaMarket } from "@/lib/coingecko/types";
import { checkFairPrice } from "./check";
import { otherIssuersAverage } from "./reference";

/** All registry RWA ids, sorted, so every asset shares one cached /rwas/markets call. */
const RWA_IDS = REGISTRY.flatMap((a) => (a.rwaId ? [a.rwaId] : [])).sort();

/** other_issuers: excludes our own issuer's tokens. all_issuers: CoinGecko's aggregate, which includes ours. */
export type ReferenceMethod = "other_issuers" | "all_issuers";

interface Reference {
  rwaId: string;
  method: ReferenceMethod;
  priceUsd: number | null;
  lastUpdatedAt: string | null;
}

function logFailure(what: string, err: unknown) {
  console.error(`[fairprice] ${what} unavailable:`, err instanceof Error ? err.message : err);
}

/** Never throws: a failed RWA call means "can't verify", not a page error. */
export async function getRwaReferences(): Promise<RwaMarket[] | null> {
  try {
    return await getRwaMarkets({ ids: RWA_IDS });
  } catch (err) {
    logFailure("RWA markets", err);
    return null;
  }
}

/** Per-issuer tickers need a paid plan; null (fall back to the aggregate) on Demo, failure or thin data. */
async function otherIssuersReference(asset: Asset, rwaId: string): Promise<Reference | null> {
  try {
    if (coinGeckoConfig().plan !== "pro") return null;
    const [tickers, issuer] = await Promise.all([
      getRwaTickers(rwaId),
      asset.issuerId ? getRwaIssuer(asset.issuerId) : null,
    ]);
    const excluded = new Set([asset.coingeckoId, ...(issuer?.tokens.map((t) => t.id) ?? [])]);
    const avg = otherIssuersAverage(tickers.tickers, excluded);
    return avg && { rwaId, method: "other_issuers", priceUsd: avg.priceUsd, lastUpdatedAt: avg.lastTradedAt };
  } catch (err) {
    logFailure("RWA tickers", err);
    return null;
  }
}

async function allIssuersReference(rwaId: string): Promise<Reference> {
  const rwa = (await getRwaReferences())?.find((r) => r.id === rwaId);
  return {
    rwaId,
    method: "all_issuers",
    priceUsd: rwa?.tokenized_market_data.current_price ?? null,
    lastUpdatedAt: rwa?.tokenized_market_data.last_updated ?? null,
  };
}

/**
 * Curated assets fall back to CoinGecko's all-issuer average. Discovered ones don't: for a stock only xStocks
 * tokenizes, that average is mostly our own token, and comparing a price with itself would always "pass".
 */
async function getReference(asset: Asset): Promise<Reference | null> {
  if (!asset.rwaId) return null;
  const other = await otherIssuersReference(asset, asset.rwaId);
  if (other || findAsset(asset.id) !== asset) return other;
  return allIssuersReference(asset.rwaId);
}

export async function getFairPrice(asset: Asset) {
  const [[{ quote }], reference] = await Promise.all([getQuotes([asset]), getReference(asset)]);
  return {
    id: asset.id,
    xstock: { coingeckoId: asset.coingeckoId, priceUsd: quote.priceUsd, lastUpdatedAt: quote.lastUpdatedAt },
    reference,
    /** Nothing independent to compare with (no other issuer trades it): shown as neutral, never as passed. */
    noReference: reference === null,
    result: checkFairPrice(quote.priceUsd, reference?.priceUsd ?? null),
  };
}

export type FairPrice = Awaited<ReturnType<typeof getFairPrice>>;

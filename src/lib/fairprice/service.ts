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

/**
 * Other issuers' average. "none": the call worked but no other issuer trades enough of it. "failed": the call
 * failed, or per-issuer tickers aren't available on this plan (Demo). The two read differently to users.
 */
async function otherIssuersReference(asset: Asset, rwaId: string): Promise<Reference | "none" | "failed"> {
  try {
    if (coinGeckoConfig().plan !== "pro") return "failed";
    const [tickers, issuer] = await Promise.all([
      getRwaTickers(rwaId),
      asset.issuerId ? getRwaIssuer(asset.issuerId) : null,
    ]);
    const excluded = new Set([asset.coingeckoId, ...(issuer?.tokens.map((t) => t.id) ?? [])]);
    const avg = otherIssuersAverage(tickers.tickers, excluded);
    return avg ? { rwaId, method: "other_issuers", priceUsd: avg.priceUsd, lastUpdatedAt: avg.lastTradedAt } : "none";
  } catch (err) {
    logFailure("RWA tickers", err);
    return "failed";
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
async function getReference(asset: Asset): Promise<{ reference: Reference | null; noReference: boolean }> {
  if (!asset.rwaId) return { reference: null, noReference: true };
  const other = await otherIssuersReference(asset, asset.rwaId);
  if (typeof other === "object") return { reference: other, noReference: false };
  if (findAsset(asset.id) === asset) return { reference: await allIssuersReference(asset.rwaId), noReference: false };
  // A failed call is "can't verify right now", not "no reference exists".
  return { reference: null, noReference: other === "none" };
}

export async function getFairPrice(asset: Asset) {
  const [[{ quote }], { reference, noReference }] = await Promise.all([getQuotes([asset]), getReference(asset)]);
  return {
    id: asset.id,
    xstock: { coingeckoId: asset.coingeckoId, priceUsd: quote.priceUsd, lastUpdatedAt: quote.lastUpdatedAt },
    reference,
    /** Nothing independent exists to compare with: shown as neutral, never as passed. A failed call isn't this. */
    noReference,
    result: checkFairPrice(quote.priceUsd, reference?.priceUsd ?? null),
  };
}

export type FairPrice = Awaited<ReturnType<typeof getFairPrice>>;

import { getCoinDetail } from "@/lib/coingecko/coins";
import { getCoinMarkets } from "@/lib/coingecko/markets";
import { getTokenPools } from "@/lib/coingecko/onchain";
import { getRwaIssuers } from "@/lib/coingecko/rwa";
import { getRwaReferences } from "@/lib/fairprice/service";
import { summarizePools } from "@/lib/liquidity/summary";
import { toPlainText } from "@/lib/text/description";
import { getQuotes } from "./quotes";
import type { Asset } from "./registry";

/** Secondary data must not take the page down: on failure it is null (never invented), and the reason is logged. */
async function optional<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (err) {
    console.error(`[detail] ${label} unavailable:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export async function getAssetDetail(asset: Asset) {
  // Prices are required (they throw); everything else is optional.
  const [[withQuote], markets, coin, issuers, rwas, pools] = await Promise.all([
    getQuotes([asset]),
    getCoinMarkets({ vsCurrency: "usd", ids: [asset.coingeckoId] }),
    optional("coin detail", () => getCoinDetail(asset.coingeckoId)),
    asset.issuerId ? optional("issuers", () => getRwaIssuers()) : null,
    asset.rwaId ? getRwaReferences() : null,
    // USDC pairs with everything, including pools with absurd reported reserves, so no liquidity figure for cash.
    asset.kind === "cash" ? null : optional("pools", () => getTokenPools("solana", asset.solanaMint)),
  ]);
  const m = markets[0];
  return {
    ...withQuote,
    /** Ticker of the underlying, from CoinGecko RWA data (e.g. "AAPL", "XAU"). */
    underlyingSymbol: rwas?.find((r) => r.id === asset.rwaId)?.symbol.toUpperCase() ?? null,
    issuerName: issuers?.find((i) => i.id === asset.issuerId)?.name ?? null,
    description: asset.about ?? toPlainText(coin?.description?.en ?? ""),
    liquidity: pools ? summarizePools(pools) : null,
    market: m
      ? { image: m.image, marketCapUsd: m.market_cap, volume24hUsd: m.total_volume, high24hUsd: m.high_24h, low24hUsd: m.low_24h }
      : null,
  };
}

export type AssetDetail = Awaited<ReturnType<typeof getAssetDetail>>;

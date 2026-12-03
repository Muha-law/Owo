import type { OnchainPoolsResponse } from "@/lib/coingecko/types";
import { LIQUIDITY_THRESHOLDS_USD, TOP_POOLS_COUNTED } from "./thresholds";

export type LiquidityLabel = "Deep" | "Okay" | "Thin";

export function liquidityLabel(usd: number): LiquidityLabel {
  if (usd > LIQUIDITY_THRESHOLDS_USD.deepAbove) return "Deep";
  if (usd >= LIQUIDITY_THRESHOLDS_USD.okayFrom) return "Okay";
  return "Thin";
}

export interface LiquiditySummary {
  totalUsd: number;
  label: LiquidityLabel;
  topDex: string | null;
  poolsCounted: number;
}

/** Sum of the largest TOP_POOLS_COUNTED pools by reserve_in_usd. Null when there are no usable pools. */
export function summarizePools(res: OnchainPoolsResponse): LiquiditySummary | null {
  const dexNames = new Map((res.included ?? []).filter((i) => i.type === "dex").map((i) => [i.id, i.attributes.name]));
  const pools = res.data
    .map((p) => ({ reserve: Number(p.attributes.reserve_in_usd), dexId: p.relationships.dex.data.id }))
    .filter((p) => Number.isFinite(p.reserve) && p.reserve > 0)
    .sort((a, b) => b.reserve - a.reserve)
    .slice(0, TOP_POOLS_COUNTED);
  if (pools.length === 0) return null;

  const totalUsd = pools.reduce((sum, p) => sum + p.reserve, 0);
  return { totalUsd, label: liquidityLabel(totalUsd), topDex: dexNames.get(pools[0].dexId) ?? null, poolsCounted: pools.length };
}

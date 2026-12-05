import type { CoinGeckoPlan } from "@/lib/config/env";
import { coinGeckoConfig } from "@/lib/config/env";
import { cgGet, type CallOptions } from "./client";
import { TTL } from "./cache";

import type { MarketChartResponse } from "./types";

export const CHART_RANGES = ["1D", "1W", "1M", "3M", "1Y", "All"] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

/** Demo keys are limited to the past 365 days (real 401, error_code 10012), so "All" is capped there. */
export function daysForRange(range: ChartRange, plan: CoinGeckoPlan): string {
  const days: Record<ChartRange, string> = { "1D": "1", "1W": "7", "1M": "30", "3M": "90", "1Y": "365", All: "max" };
  return range === "All" && plan === "demo" ? "365" : days[range];
}

export async function getPriceChart(id: string, range: ChartRange, opts: CallOptions = {}) {
  const config = opts.config ?? coinGeckoConfig();
  const days = daysForRange(range, config.plan);
  const chart = await cgGet<MarketChartResponse>(
    `/coins/${encodeURIComponent(id)}/market_chart`,
    { vs_currency: "usd", days }, // auto granularity: 5-min for 1 day, hourly to 90 days, daily beyond
    { ...opts, config, ttlMs: TTL.chart },
  );
  return { days, prices: chart.prices };
}

/**
 * Naira per dollar since `sinceMs`, as CoinGecko prices USDC in NGN ([unix ms, NGN] points). Whole days, so nearby
 * requests share one cached call. Pro keys only reach past 365 days; Demo keys are capped there.
 */
export async function getNairaHistory(sinceMs: number, opts: CallOptions = {}) {
  const config = opts.config ?? coinGeckoConfig();
  const wanted = Math.ceil((Date.now() - sinceMs) / 86_400_000) + 1;
  const days = String(config.plan === "demo" ? Math.min(wanted, 365) : wanted);
  const chart = await cgGet<MarketChartResponse>("/coins/usd-coin/market_chart", { vs_currency: "ngn", days }, { ...opts, config, ttlMs: TTL.chart });
  return chart.prices;
}

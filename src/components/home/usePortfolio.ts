"use client";

import { useEffect, useMemo, useState } from "react";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { ChartRange } from "@/lib/coingecko/charts";
import { getJson } from "@/lib/getJson";
import { pollWhileVisible } from "@/lib/poll";
import { holdingsHistory, portfolioTotals, valueHoldings, type Balances, type PricePoint, addEarn } from "@/lib/portfolio/value";

const PRICE_REFRESH_MS = 30_000;

/**
 * Live portfolio for a wallet: prices every 30s while visible, balances on load and whenever the
 * page regains focus, and the history (over `range`) of what the current holdings were worth.
 */
/** Per held token (not USDC): raw amount, decimals and current UI multiplier. */
export type TokenUnits = Record<
  string,
  { raw: string; decimals: number; multiplier: number; multiplierSince: number | null; previousMultiplier: number | null }
>;

/** `earnUsd`: USDC in Earn, counted in the totals and the chart as a constant (it doesn't move with prices). */
export function usePortfolio(address: string | null, range: ChartRange = "1W", earnUsd = 0) {
  const [assets, setAssets] = useState<AssetWithQuote[] | null>(null);
  const [pricesFailed, setPricesFailed] = useState(false);
  const [balances, setBalances] = useState<{ address: string; balances: Balances; units: TokenUnits } | null>(null);
  const [balancesFailed, setBalancesFailed] = useState(false);
  const [history, setHistory] = useState<{ key: string; points: PricePoint[] } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const res = await getJson<{ assets: AssetWithQuote[] }>("/api/assets");
      if (cancelled) return;
      if (res) setAssets(res.assets);
      setPricesFailed(!res);
    };
    const stop = pollWhileVisible(() => void refresh(), PRICE_REFRESH_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [attempt]);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const refresh = async () => {
      const res = await getJson<{ balances: Balances; raw: Record<string, string>; units?: Record<string, { decimals: number; multiplier: number; multiplierSince: number | null; previousMultiplier: number | null }> }>(
        `/api/wallet/${address}/balances`,
      );
      if (cancelled) return;
      if (res) {
        const units = Object.fromEntries(Object.entries(res.units ?? {}).map(([id, u]) => [id, { ...u, raw: res.raw[id] ?? "0" }]));
        setBalances({ address, balances: res.balances, units });
      }
      setBalancesFailed(!res);
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, [address, attempt]);

  // Balances of another wallet (after a switch) are never shown.
  const current = balances && balances.address === address ? balances.balances : null;
  const units = balances && balances.address === address ? balances.units : null;
  const holdings = useMemo(() => (assets && current ? valueHoldings(current, assets) : null), [assets, current]);
  const usdcNgn = assets?.find((a) => a.id === "usdc")?.quote.priceNgn ?? null;
  const totals = useMemo(() => (holdings ? addEarn(portfolioTotals(holdings), earnUsd, usdcNgn) : null), [holdings, earnUsd, usdcNgn]);

  const held = holdings?.map((h) => `${h.asset.id}:${h.amount}`).join(",") ?? "";
  const historyKey = held && `${range}|${held}`;
  useEffect(() => {
    if (!historyKey) return;
    let cancelled = false;
    const [keyRange, keyHeld] = historyKey.split("|");
    Promise.all(
      keyHeld.split(",").map(async (entry) => {
        const [id, amount] = entry.split(":");
        const res = await getJson<{ prices: PricePoint[] }>(`/api/assets/${id}/chart?range=${keyRange}`);
        return { amount: Number(amount), prices: res?.prices ?? [] };
      })
    ).then((series) => {
      // A missing series would understate the past; show no chart rather than a wrong one.
      if (!cancelled) setHistory({ key: historyKey, points: series.some((s) => !s.prices.length) ? [] : holdingsHistory(series) });
    });
    return () => {
      cancelled = true;
    };
  }, [historyKey]);

  return {
    holdings,
    totals,
    // The previous range's chart stays (dimmed by the caller) while the next one loads, like the asset page.
    history: history && history.key.endsWith(`|${held}`) ? history.points.map(([t, v]): PricePoint => [t, v + earnUsd]) : null,
    historyLoading: !!historyKey && history?.key !== historyKey,
    failed: (pricesFailed && !assets) || (balancesFailed && !current),
    retry: () => setAttempt((n) => n + 1),
    assets,
    /** Raw amount, decimals and UI multiplier of each held xStock, for dividends. */
    units,
  };
}

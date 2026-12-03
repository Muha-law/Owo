"use client";

import { useEffect, useMemo, useState } from "react";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import { getJson } from "@/lib/getJson";
import { pollWhileVisible } from "@/lib/poll";
import { holdingsHistory, portfolioTotals, valueHoldings, type Balances, type PricePoint } from "@/lib/portfolio/value";

const PRICE_REFRESH_MS = 30_000;

/**
 * Live portfolio for a wallet: prices every 30s while visible, balances on load and whenever the
 * page regains focus, and a 7-day history of what the current holdings were worth.
 */
export function usePortfolio(address: string | null) {
  const [assets, setAssets] = useState<AssetWithQuote[] | null>(null);
  const [pricesFailed, setPricesFailed] = useState(false);
  const [balances, setBalances] = useState<{ address: string; balances: Balances } | null>(null);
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
      const res = await getJson<{ balances: Balances }>(`/api/wallet/${address}/balances`);
      if (cancelled) return;
      if (res) setBalances({ address, balances: res.balances });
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
  const holdings = useMemo(() => (assets && current ? valueHoldings(current, assets) : null), [assets, current]);
  const totals = useMemo(() => (holdings ? portfolioTotals(holdings) : null), [holdings]);

  const historyKey = holdings?.map((h) => `${h.asset.id}:${h.amount}`).join(",") ?? "";
  useEffect(() => {
    if (!historyKey) return;
    let cancelled = false;
    const held = historyKey.split(",").map((s) => s.split(":") as [string, string]);
    Promise.all(
      held.map(async ([id, amount]) => {
        const res = await getJson<{ prices: PricePoint[] }>(`/api/assets/${id}/chart?range=1W`);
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
    history: history && history.key === historyKey ? history.points : null,
    failed: (pricesFailed && !assets) || (balancesFailed && !current),
    retry: () => setAttempt((n) => n + 1),
    assets,
  };
}

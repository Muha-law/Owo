"use client";

import { useEffect, useState } from "react";
import { trackDividends, type DividendBase } from "@/lib/dividends/track";
import type { Holding } from "@/lib/portfolio/value";
import type { TokenUnits } from "./usePortfolio";

export interface Dividends {
  /** Reinvested dividends per holding id, valued at today's price. */
  usd: Record<string, number>;
  totalUsd: number;
  /** When this device started tracking (the oldest holding's start), ms. */
  since: number;
}

const key = (address: string) => `owo:dividends:${address}`;

/**
 * Dividends earned on xStocks since this device first saw each holding (see lib/dividends/track: the history before
 * that can't be rebuilt from the chain). Records live in this browser's storage, per wallet.
 */
export function useDividends(address: string | null, units: TokenUnits | null, holdings: Holding[] | null): Dividends | null {
  const [records, setRecords] = useState<Record<string, DividendBase> | null>(null);
  useEffect(() => {
    if (!address || !units) return;
    let stored: Record<string, DividendBase> = {};
    try {
      stored = JSON.parse(localStorage.getItem(key(address)) ?? "{}") as Record<string, DividendBase>;
    } catch {
      // unreadable: start again
    }
    const now = Date.now();
    const next = { ...stored };
    for (const [id, u] of Object.entries(units)) next[id] = trackDividends(stored[id], u.multiplier, u.raw, u.decimals, now);
    try {
      localStorage.setItem(key(address), JSON.stringify(next));
    } catch {
      // storage full or blocked: still show this visit's numbers
    }
    void Promise.resolve().then(() => setRecords(next)); // after the effect, like the fetch-driven hooks (no cascading render)
  }, [address, units]);

  if (!records || !holdings) return null;
  const usd: Record<string, number> = {};
  let since = Infinity;
  for (const h of holdings) {
    const r = records[h.asset.id];
    if (!r || h.asset.quote.priceUsd === null) continue;
    usd[h.asset.id] = r.shares * h.asset.quote.priceUsd;
    since = Math.min(since, r.since);
  }
  if (since === Infinity) return null;
  return { usd, totalUsd: Object.values(usd).reduce((a, b) => a + b, 0), since };
}

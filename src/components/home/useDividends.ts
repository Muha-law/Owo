"use client";

import { useEffect, useState } from "react";
import { launchDividendPct, seedFromFirstBuy, trackDividends, type DividendBase } from "@/lib/dividends/track";
import type { Holding } from "@/lib/portfolio/value";
import type { TokenUnits } from "./usePortfolio";

export interface Dividends {
  /** Reinvested dividends per holding id, valued at today's price. */
  usd: Record<string, number>;
  totalUsd: number;
  /** Where counting starts (the oldest holding's start), ms: the first visible buy where the chain proves it, else when this device first saw the holding. */
  since: number;
  /** Per holding: % reinvested since the token launched, from its multiplier (null: includes a split). */
  launchPct: Record<string, number | null>;
}

const key = (address: string) => `owo:dividends:${address}`;

/**
 * The user's dividends on xStocks, counted from their first visible buy when the chain proves no dividend since, else
 * from when this device first saw the holding (see lib/dividends/track). Records live in this browser, per wallet.
 */
export function useDividends(
  address: string | null,
  units: TokenUnits | null,
  holdings: Holding[] | null,
  firstBuy: Record<string, number> | null,
): Dividends | null {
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
    for (const [id, u] of Object.entries(units)) {
      next[id] = seedFromFirstBuy(trackDividends(stored[id], u.multiplier, u.raw, u.decimals, now), firstBuy?.[id] ?? null, u.multiplierSince);
    }
    try {
      localStorage.setItem(key(address), JSON.stringify(next));
    } catch {
      // storage full or blocked: still show this visit's numbers
    }
    void Promise.resolve().then(() => setRecords(next)); // after the effect, like the fetch-driven hooks (no cascading render)
  }, [address, units, firstBuy]);

  if (!records || !holdings) return null;
  const usd: Record<string, number> = {};
  const launchPct: Record<string, number | null> = {};
  let since = Infinity;
  for (const h of holdings) {
    const r = records[h.asset.id];
    if (!r || h.asset.quote.priceUsd === null) continue;
    usd[h.asset.id] = r.shares * h.asset.quote.priceUsd;
    const u = units?.[h.asset.id];
    if (u) launchPct[h.asset.id] = launchDividendPct(u.multiplier);
    since = Math.min(since, r.since);
  }
  if (since === Infinity) return null;
  return { usd, totalUsd: Object.values(usd).reduce((a, b) => a + b, 0), since, launchPct };
}

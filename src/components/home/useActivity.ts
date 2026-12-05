"use client";

import { useEffect, useState } from "react";
import { getJson } from "@/lib/getJson";
import type { ActivityItem } from "@/lib/solana/activity";

export interface WalletActivity {
  items: ActivityItem[];
  /** The whole history was read, so the oldest item really is the first. */
  complete: boolean;
}

/** The wallet's Activity, loaded once for Home (Naira Shield's first deposit, dividends' first buys). */
export function useActivity(address: string | null): WalletActivity | null {
  const [state, setState] = useState<{ address: string; activity: WalletActivity } | null>(null);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    void getJson<WalletActivity>(`/api/wallet/${address}/activity`).then((a) => !cancelled && a && setState({ address, activity: a }));
    return () => {
      cancelled = true;
    };
  }, [address]);
  return state?.address === address ? state.activity : null;
}

/** Oldest visible buy per asset id (items are newest first). */
export function firstBuys(activity: WalletActivity | null): Record<string, number> | null {
  if (!activity) return null;
  const out: Record<string, number> = {};
  for (const i of activity.items) if (i.side === "buy" && i.time !== null) out[i.assetId] = i.time;
  return out;
}

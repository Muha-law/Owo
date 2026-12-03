"use client";

import { useSyncExternalStore } from "react";
import { isNyseOpen } from "@/lib/market/hours";

const subscribe = (onChange: () => void) => {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
};

/** null during server render: market status depends on the viewer's current time. */
export function useMarketOpen(): boolean | null {
  return useSyncExternalStore(subscribe, () => isNyseOpen(new Date()), () => null);
}

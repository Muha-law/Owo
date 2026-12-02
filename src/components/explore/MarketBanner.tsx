"use client";

import { useSyncExternalStore } from "react";
import { isNyseOpen } from "@/lib/market/hours";

const subscribe = (onChange: () => void) => {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
};

export function MarketBanner() {
  // null on the server: market status depends on the viewer's current time, so it renders client-side only.
  const open = useSyncExternalStore(subscribe, () => isNyseOpen(new Date()), () => null);
  if (open === null) return <div className="h-14" aria-hidden="true" />;

  if (open) {
    return (
      <p role="status" className="rounded-card bg-brand-soft px-4 py-3 text-sm font-medium text-brand">
        US market is open.
      </p>
    );
  }
  return (
    <p role="status" className="rounded-card bg-warn-bg px-4 py-3 text-sm text-warn-ink">
      <strong className="font-semibold">US market is closed.</strong> You can still buy, but prices can drift
      from the last close until the market reopens.
    </p>
  );
}

"use client";

import { useMarketOpen } from "@/components/market/useMarketOpen";

export function MarketBanner() {
  const open = useMarketOpen();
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

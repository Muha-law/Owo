"use client";

import { useMarketOpen } from "@/components/market/useMarketOpen";

export function MarketBanner() {
  const open = useMarketOpen();
  if (open === null) return <div className="h-14" aria-hidden="true" />;

  if (open) {
    return (
      <p role="status" className="rounded-[14px] border border-brand-line bg-brand-soft px-4 py-3.5 text-sm font-medium text-brand-deep">
        US market is open.
      </p>
    );
  }
  return (
    <p role="status" className="flex items-start gap-3 rounded-[14px] border border-warn-line bg-warn-bg px-4 py-3.5 text-sm leading-normal text-warn-ink">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A8741E" strokeWidth="2" aria-hidden="true" className="mt-0.5 flex-none">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <span>
        <strong className="font-semibold">US market is closed.</strong> You can still buy, but prices can drift from the last
        close until the market reopens.
      </span>
    </p>
  );
}

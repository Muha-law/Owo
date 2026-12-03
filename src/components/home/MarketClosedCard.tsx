"use client";

import { useMarketOpen } from "@/components/market/useMarketOpen";

/** Desktop note (Desktop.dc.html), shown only while the US market is closed. */
export function MarketClosedCard() {
  if (useMarketOpen() !== false) return null;
  return (
    <section className="flex flex-col gap-1.5 rounded-[20px] bg-warn-bg px-5 py-[18px] text-warn-ink">
      <h2 className="text-[15px] font-semibold">US market closed</h2>
      <p className="text-[13px] leading-normal">
        Trading stays open on Solana. Prices may drift from the last close until the market reopens, and we&apos;ll warn
        you before you buy.
      </p>
    </section>
  );
}

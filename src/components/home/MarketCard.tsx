"use client";

import { useMarketOpen } from "@/components/market/useMarketOpen";

/** Market status card for the Home rail (Owo App.dc.html), open or closed. */
export function MarketCard() {
  const open = useMarketOpen();
  if (open === null) return null;
  return (
    <section
      className={`flex flex-col gap-1 rounded-2xl border px-[18px] py-4 ${open ? "border-brand-line bg-brand-soft text-brand-deep" : "border-warn-line bg-warn-bg text-warn-ink"}`}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden="true" className={`size-2 rounded-full ${open ? "bg-brand" : "bg-[#A8741E]"}`} />
        {open ? "US market open" : "US market closed"}
      </h2>
      <p className="text-[13px] leading-normal opacity-85">
        {open
          ? "Onchain prices follow US trading until 4:00 pm ET. Trading on Solana continues after the bell."
          : "Trading stays open on Solana. Prices may drift from the last close until the market reopens, and we'll warn you before you buy."}
      </p>
    </section>
  );
}

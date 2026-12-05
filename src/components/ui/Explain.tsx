"use client";

import { useId } from "react";

/** Plain-language explainers behind the "?" buttons. */
export const EXPLAINERS = {
  tokenized: {
    title: "Tokenized stock",
    body: "A token on Solana that tracks one real share. The issuer (for most stocks here, xStocks) holds the actual shares and backs each token 1:1, so you can own a fraction from $0.50 and trade any time. You own the token, not a share registered in your name, so you rely on the issuer holding the shares.",
  },
  slippage: {
    title: "Max slippage",
    body: "Prices can move in the seconds between your quote and the trade. Max slippage is the most worse than the quote you'll accept: if the price moves further, the trade is cancelled and nothing is spent except, sometimes, a tiny network fee.",
  },
  impact: {
    title: "Price impact",
    body: "How much your own order moves the price, because it trades against the liquidity available on Solana. Small orders in deep markets barely move it; a big order in a thin market can cost noticeably more than the quoted price.",
  },
  apr: {
    title: "APR",
    body: "The yearly interest rate, before compounding. It is set by borrowing demand on Jupiter Lend and changes all the time, so it isn't a promise. Interest is added to your position continuously (compounding makes the yearly yield, APY, a little higher).",
  },
  fairprice: {
    title: "Fair price check",
    body: "We compare this token's price with the same stock from other issuers, using CoinGecko data. If it's far off, you may be overpaying (or selling too cheap), so we warn you before you trade.",
  },
} as const;

/**
 * A "?" that opens a short explanation in a popover (top layer: works inside rows, flex lines and dialogs; closes on
 * Escape or a tap outside). Uses <span>s so it's valid inside <p>, <dt> and headings.
 */
export function Explain({ topic }: { topic: keyof typeof EXPLAINERS }) {
  const id = useId();
  const { title, body } = EXPLAINERS[topic];
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`What is ${title.toLowerCase()}?`}
        className="ml-1 inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong align-middle text-[11px] leading-none font-semibold text-muted hover:text-ink"
      >
        ?
      </button>
      <span
        popover="auto"
        id={id}
        role="note"
        className="m-auto w-[min(92vw,380px)] rounded-2xl border border-line bg-surface p-4 text-left text-sm leading-relaxed font-normal text-ink-2 shadow-lg backdrop:bg-black/20"
      >
        <span className="block font-semibold text-ink">{title}</span>
        <span className="mt-1 block">{body}</span>
      </span>
    </>
  );
}

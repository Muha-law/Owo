"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";

const CARDS = [
  {
    title: "US stocks, as tokens",
    body: "Each stock here is a token on Solana that tracks a US stock. The issuer (xStocks) says it holds the real shares behind it, 1:1. You own the token, not the share. Buy from $0.50, even when US markets are closed.",
  },
  {
    title: "USDC is your dollars",
    body: "USDC is a digital dollar made by Circle: 1 USDC is meant to be worth $1, backed by cash and short-term US government debt. You add USDC, then buy stocks with it, and sell back to USDC.",
  },
  {
    title: "Your login controls your wallet",
    body: "owó never holds your money. Only you can sign for your wallet, so owó can't move your money. We can't reverse a transfer either: always check an address before you send. The issuers of USDC and xStocks can freeze their tokens.",
  },
];

const seenKey = (address: string) => `owo:guide-seen:${address}`;

/** Three swipeable cards on the first visit after login, per wallet. Skippable; never blocks Home. */
export function FirstRunGuide({ address }: { address: string | null }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!address) return;
    let seen = true;
    try {
      seen = localStorage.getItem(seenKey(address)) === "1";
    } catch {
      // storage blocked: don't show it on every visit
    }
    if (!seen) void Promise.resolve().then(() => setOpen(true)); // after the effect (no cascading render)
  }, [address]);

  const close = () => {
    setOpen(false);
    try {
      if (address) localStorage.setItem(seenKey(address), "1");
    } catch {
      // ignore
    }
  };
  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  const last = index === CARDS.length - 1;

  return (
    <Sheet title="Welcome to owó" open={open} onClose={close}>
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="mt-3 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {CARDS.map((c, i) => (
          <section
            key={c.title}
            aria-label={`${i + 1} of ${CARDS.length}: ${c.title}`}
            className="w-full shrink-0 snap-center rounded-2xl bg-brand-soft p-5"
          >
            <p className="font-mono text-xs text-brand-deep">
              {i + 1} / {CARDS.length}
            </p>
            <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{c.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{c.body}</p>
          </section>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
        {CARDS.map((c, i) => (
          <span key={c.title} className={`h-1.5 rounded-full ${i === index ? "w-5 bg-ink" : "w-1.5 bg-line-strong"}`} />
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={close} className="h-11 flex-1 rounded-[10px] border border-line text-sm font-semibold">
          Skip
        </button>
        <button
          type="button"
          onClick={() => (last ? close() : go(index + 1))}
          className="h-11 flex-1 rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand"
        >
          {last ? "Get started" : "Next"}
        </button>
      </div>
    </Sheet>
  );
}

"use client";

import { formatMoney, formatPct, type DisplayCurrency } from "@/lib/format";
import type { PortfolioTotals, PricePoint } from "@/lib/portfolio/value";
import { Sparkline } from "./Sparkline";

const HISTORY_NOTE = "Based on what you hold now, valued over the past 7 days. Not your past returns.";

export function TotalCard({
  totals,
  history,
  currency,
  onCurrency,
}: {
  totals: PortfolioTotals | null;
  history: PricePoint[] | null;
  currency: DisplayCurrency;
  onCurrency: (c: DisplayCurrency) => void;
}) {
  // NGN figures use CoinGecko's own NGN prices; the change converts at the portfolio's USD/NGN ratio.
  const ngnPerUsd = totals && totals.valueUsd > 0 ? totals.valueNgn / totals.valueUsd : null;
  const total = totals ? (currency === "NGN" ? totals.valueNgn : totals.valueUsd) : null;
  const change = totals ? (currency === "NGN" ? (ngnPerUsd ? totals.change24hUsd * ngnPerUsd : null) : totals.change24hUsd) : null;
  const up = (totals?.change24hUsd ?? 0) >= 0;
  const first = history?.[0]?.[1];
  const last = history?.at(-1)?.[1];

  return (
    <section aria-label="Portfolio value" className="overflow-hidden rounded-card bg-ink p-5 text-surface md:p-7">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm text-white/70">Total value</h2>
        <div role="group" aria-label="Currency" className="flex rounded-chip bg-white/10 p-1 text-xs font-semibold">
          {(["USD", "NGN"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={currency === c}
              onClick={() => onCurrency(c)}
              className="min-h-9 min-w-12 rounded-chip px-3 text-white/70 aria-pressed:bg-surface aria-pressed:text-ink"
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {totals ? (
        <>
          <p className="mt-2 font-display text-4xl font-extrabold tracking-tight tabular-nums md:text-5xl">
            {formatMoney(total, currency)}
          </p>
          {totals.change24hPct !== null && (
            <p className={`mt-1 text-sm font-semibold tabular-nums ${up ? "text-brand-bright" : "text-[#FF8A80]"}`}>
              {`${up ? "+" : "−"}${formatMoney(Math.abs(change ?? 0), currency)} (${formatPct(totals.change24hPct)})`}
              <span className="font-normal text-white/70"> today</span>
            </p>
          )}
          {totals.unpriced > 0 && (
            <p className="mt-1 text-xs text-white/70">
              {totals.unpriced} holding{totals.unpriced > 1 ? "s" : ""} left out: no price right now.
            </p>
          )}
        </>
      ) : (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <span className="block h-10 w-48 animate-pulse rounded bg-white/15" />
          <span className="block h-4 w-32 animate-pulse rounded bg-white/15" />
        </div>
      )}

      {history && history.length > 1 && first !== undefined && last !== undefined && (
        <figure className="mt-4">
          <Sparkline
            points={history}
            className="h-14 w-full md:h-40"
            label={`What your current holdings were worth over the past 7 days, from ${formatMoney(first, "USD")} to ${formatMoney(last, "USD")}.`}
          />
          <figcaption className="mt-1 text-[11px] text-white/60" title={HISTORY_NOTE}>
            Past 7 days · based on what you hold now
          </figcaption>
        </figure>
      )}
    </section>
  );
}

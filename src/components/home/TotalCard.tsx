"use client";

import type { ChartRange } from "@/lib/coingecko/charts";
import { formatMoney, formatPct, type DisplayCurrency } from "@/lib/format";
import type { PortfolioTotals, PricePoint } from "@/lib/portfolio/value";
import { Sparkline } from "./Sparkline";

export const HOME_RANGES: { range: ChartRange; label: string }[] = [
  { range: "1W", label: "past week" },
  { range: "1M", label: "past month" },
  { range: "3M", label: "past 3 months" },
  { range: "1Y", label: "past year" },
  { range: "All", label: "all time" },
];

const SOFT = "text-night-muted";
const PILLS = "flex gap-0.5 rounded-chip bg-night-2 p-[3px]";
const PILL = `min-h-7 rounded-chip px-[11px] font-mono text-[11px] font-medium ${SOFT} aria-pressed:bg-surface aria-pressed:text-ink`;

function Pills<T extends string>({ label, options, value, onChange, className = "" }: {
  label: string;
  options: { value: T; text: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`${PILLS} ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={PILL}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function TotalCard({
  totals,
  history,
  historyLoading,
  currency,
  onCurrency,
  range,
  onRange,
}: {
  totals: PortfolioTotals | null;
  history: PricePoint[] | null;
  historyLoading: boolean;
  currency: DisplayCurrency;
  onCurrency: (c: DisplayCurrency) => void;
  range: ChartRange;
  onRange: (r: ChartRange) => void;
}) {
  // NGN figures use CoinGecko's own NGN prices; the change converts at the portfolio's USD/NGN ratio.
  const ngnPerUsd = totals && totals.valueUsd > 0 ? totals.valueNgn / totals.valueUsd : null;
  const inCurrency = (usd: number, c: DisplayCurrency) => (c === "NGN" ? (ngnPerUsd === null ? null : usd * ngnPerUsd) : usd);
  const up = (totals?.change24hUsd ?? 0) >= 0;
  const rangeLabel = HOME_RANGES.find((r) => r.range === range)?.label ?? "";
  const first = history?.[0]?.[1];
  const last = history?.at(-1)?.[1];

  const change = (c: DisplayCurrency) =>
    totals && totals.change24hPct !== null ? (
      <span className={`font-semibold ${up ? "text-brand-bright" : "text-[#FF8A80]"}`}>
        {`${up ? "+" : "−"}${formatMoney(Math.abs(inCurrency(totals.change24hUsd, c) ?? 0), c)} (${formatPct(totals.change24hPct)})`}
      </span>
    ) : null;

  const other: DisplayCurrency = currency === "NGN" ? "USD" : "NGN";
  const label = `What your current holdings were worth over the ${rangeLabel}, from ${formatMoney(first ?? null, "USD")} to ${formatMoney(last ?? null, "USD")}.`;

  // Owo App.dc.html: one layout at every width. The figure follows the currency toggle; the other currency sits beside the change.
  return (
    <section aria-label="Portfolio value" className="overflow-hidden rounded-card bg-night px-5 pt-5 text-surface md:px-[26px] md:pt-[26px]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2.5">
          <h2 className={`text-[13px] ${SOFT}`}>Total value</h2>
          {totals ? (
            <>
              <p className="text-[44px] leading-[0.95] font-semibold tracking-[-0.05em] whitespace-nowrap tabular-nums md:text-[56px] xl:text-[64px]">
                {formatMoney(currency === "NGN" ? totals.valueNgn : totals.valueUsd, currency)}
              </p>
              <p className={`text-sm tabular-nums ${SOFT}`}>
                {change(currency)}
                {change(currency) ? " today · " : ""}≈ {formatMoney(other === "NGN" ? totals.valueNgn : totals.valueUsd, other)}
              </p>
              {totals.unpriced > 0 && (
                <p className={`text-xs ${SOFT}`}>
                  {totals.unpriced} holding{totals.unpriced > 1 ? "s" : ""} left out: no price right now.
                </p>
              )}
            </>
          ) : (
            <div className="space-y-2 py-1" aria-hidden="true">
              <span className="block h-12 w-56 animate-pulse rounded bg-white/15" />
              <span className="block h-4 w-32 animate-pulse rounded bg-white/15" />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 md:flex-col md:items-end md:gap-2.5">
          <Pills
            label="Chart range"
            value={range}
            onChange={onRange}
            options={HOME_RANGES.map((r) => ({ value: r.range, text: r.range }))}
          />
          <Pills label="Currency" value={currency} onChange={onCurrency} options={[{ value: "USD", text: "USD" }, { value: "NGN", text: "NGN" }]} />
        </div>
      </div>

      {history && history.length > 1 && first !== undefined && last !== undefined ? (
        <figure className={`-mx-5 mt-[18px] transition-opacity md:-mx-[26px] ${historyLoading ? "opacity-60" : ""}`}>
          <Sparkline points={history} fill="rgba(111,211,160,0.16)" className="block h-[160px] w-full md:h-[200px]" label={label} />
          <figcaption className={`px-5 pt-1 pb-3 text-[11px] md:px-[26px] ${SOFT}`}>
            {rangeLabel.charAt(0).toUpperCase() + rangeLabel.slice(1)} · based on what you hold now, not past returns
          </figcaption>
        </figure>
      ) : (
        <div className="h-5" />
      )}
    </section>
  );
}

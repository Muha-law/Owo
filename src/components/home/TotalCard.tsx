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

const SOFT = "text-[#B9C2BC]"; // secondary text on the dark card (docs/design)
const PILLS = "flex rounded-chip bg-[#1F2A24] p-[3px]";
const PILL = `min-h-8 rounded-chip px-2.5 text-xs font-semibold ${SOFT} aria-pressed:bg-surface aria-pressed:text-ink`;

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

/**
 * Mobile (Home.dc.html): USD/NGN toggle and a line sparkline. Desktop (Desktop.dc.html): range tabs, the other
 * currency as "≈ ₦…", and a taller filled chart.
 */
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

  return (
    <section aria-label="Portfolio value" className="flex flex-col gap-1.5 rounded-[24px] bg-ink p-5 text-surface md:gap-2 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className={`text-[13px] ${SOFT}`}>Total value</h2>
          {totals ? (
            <>
              <p className="font-display text-[38px] leading-tight font-extrabold tracking-[-1px] tabular-nums md:text-[44px] md:tracking-[-1.2px]">
                {/* Mobile follows the toggle; desktop shows USD with naira beside it, as in the design. */}
                <span className="md:hidden">{formatMoney(currency === "NGN" ? totals.valueNgn : totals.valueUsd, currency)}</span>
                <span className="hidden md:inline">{formatMoney(totals.valueUsd, "USD")}</span>
              </p>
              <p className="text-[13px] tabular-nums md:text-sm">
                <span className="md:hidden">
                  {change(currency)}
                  {change(currency) && <span className={SOFT}> today</span>}
                </span>
                <span className="hidden md:inline">
                  {change("USD")}
                  <span className={SOFT}>
                    {change("USD") ? " today · " : ""}≈ {formatMoney(totals.valueNgn, "NGN")}
                  </span>
                </span>
              </p>
              {totals.unpriced > 0 && (
                <p className={`text-xs ${SOFT}`}>
                  {totals.unpriced} holding{totals.unpriced > 1 ? "s" : ""} left out: no price right now.
                </p>
              )}
            </>
          ) : (
            <div className="space-y-2 py-1" aria-hidden="true">
              <span className="block h-10 w-48 animate-pulse rounded bg-white/15" />
              <span className="block h-4 w-32 animate-pulse rounded bg-white/15" />
            </div>
          )}
        </div>
        <Pills
          label="Currency"
          className="md:hidden"
          value={currency}
          onChange={onCurrency}
          options={[{ value: "USD", text: "USD" }, { value: "NGN", text: "NGN" }]}
        />
        <Pills
          label="Chart range"
          className="hidden md:flex"
          value={range}
          onChange={onRange}
          options={HOME_RANGES.map((r) => ({ value: r.range, text: r.range }))}
        />
      </div>

      {history && history.length > 1 && first !== undefined && last !== undefined && (
        <figure className={`mt-1.5 md:mt-2 ${historyLoading ? "opacity-60 transition-opacity" : "transition-opacity"}`}>
          {/* Two renders: line only on mobile, filled on desktop (as in the mocks). */}
          <Sparkline
            points={history}
            className="h-14 w-full md:hidden"
            label={`What your current holdings were worth over the ${rangeLabel}, from ${formatMoney(first, "USD")} to ${formatMoney(last, "USD")}.`}
          />
          <Sparkline
            points={history}
            fill="#16302A"
            className="hidden h-[170px] w-full md:block"
            label={`What your current holdings were worth over the ${rangeLabel}, from ${formatMoney(first, "USD")} to ${formatMoney(last, "USD")}.`}
          />
          <figcaption className={`mt-1 text-[11px] ${SOFT}`}>
            {rangeLabel.charAt(0).toUpperCase() + rangeLabel.slice(1)} · based on what you hold now, not past returns
          </figcaption>
        </figure>
      )}
    </section>
  );
}

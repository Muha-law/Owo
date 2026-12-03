"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import type { AssetDetail } from "@/lib/assets/detail";
import type { Asset } from "@/lib/assets/registry";
import { rangeChange } from "@/lib/chart/change";
import type { ChartRange } from "@/lib/coingecko/charts";
import type { FairPrice } from "@/lib/fairprice/service";
import { formatNgn, formatPct, formatUsd } from "@/lib/format";
import { pollWhileVisible } from "@/lib/poll";
import { useMarketOpen } from "@/components/market/useMarketOpen";
import { AssetDetails } from "./AssetDetails";
import { AssetTile } from "./AssetTile";
import { BuyPanel } from "./BuyPanel";
import { FairPriceCard } from "./FairPriceCard";
import { PriceChart, type ChartPoint } from "./PriceChart";

const REFRESH_MS = 30_000;
// Literal list (not imported from charts.ts) so the client bundle doesn't pull in server config code.
const RANGES: { range: ChartRange; label: string }[] = [
  { range: "1D", label: "past day" },
  { range: "1W", label: "past week" },
  { range: "1M", label: "past month" },
  { range: "1Y", label: "past year" },
  { range: "All", label: "all time" },
];

/** Backing claims we show, keyed by issuer. xStocks' own CoinGecko description: "backed 1:1 by the underlying assets". */
const BACKING_CLAIMS: Record<string, string> = { "xstocks-ecosystem": "1:1 backed" };

function subline(asset: Asset, detail: AssetDetail | null): string {
  if (asset.kind === "cash") return `${asset.ticker} · on Solana`;
  const parts = [detail?.underlyingSymbol ?? asset.ticker];
  if (detail?.issuerName) parts.push(`${asset.kind === "commodity" ? "issued" : "tokenized"} by ${detail.issuerName}`);
  const claim = asset.issuerId ? BACKING_CLAIMS[asset.issuerId] : undefined;
  if (claim) parts.push(claim);
  return parts.join(" · ");
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

type ChartState = { range: ChartRange; prices: ChartPoint[] } | null;

export function AssetView({ asset }: { asset: Asset }) {
  const [detail, setDetail] = useState<AssetDetail | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);
  const [fairPrice, setFairPrice] = useState<FairPrice | null>(null);
  const [fairFailed, setFairFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [range, setRange] = useState<ChartRange>("1M");
  const [chart, setChart] = useState<ChartState>(null); // old chart stays while the next range loads
  const [chartLoading, setChartLoading] = useState(true);
  const [chartFailed, setChartFailed] = useState(false);

  const marketOpen = useMarketOpen();

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const [d, f] = await Promise.all([
        getJson<{ asset: AssetDetail }>(`/api/assets/${asset.id}`),
        getJson<FairPrice>(`/api/assets/${asset.id}/fairprice`),
      ]);
      if (cancelled) return;
      if (d) setDetail(d.asset);
      setDetailFailed(!d);
      if (f) setFairPrice(f);
      setFairFailed(!f);
    };
    const stop = pollWhileVisible(() => void refresh(), REFRESH_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [asset.id, attempt]);

  useEffect(() => {
    let cancelled = false;
    getJson<{ prices: ChartPoint[] }>(`/api/assets/${asset.id}/chart?range=${range}`).then((res) => {
      if (cancelled) return;
      if (res) setChart({ range, prices: res.prices });
      setChartFailed(!res);
      setChartLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [asset.id, range, attempt]);

  const selectRange = (r: ChartRange) => {
    if (r === range) return;
    setChartLoading(true);
    setRange(r);
  };
  const retry = () => {
    setDetailFailed(false);
    setChartLoading(true);
    setAttempt((n) => n + 1);
  };

  const quote = detail?.quote ?? null;
  const change = chart ? rangeChange(chart.prices) : null;
  const rangeLabel = RANGES.find((r) => r.range === (chart?.range ?? range))?.label ?? "";
  const up = (change?.abs ?? 0) >= 0;

  return (
    <>
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_340px] md:gap-8">
        <div className="space-y-6">
          <Link
            href="/explore"
            aria-label="Back to Explore"
            className="-ml-2 inline-flex size-11 items-center justify-center rounded-button hover:bg-surface md:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>

          <header>
            <div className="flex items-center gap-3">
              <AssetTile tile={asset.tile} size="lg" />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-extrabold tracking-tight">{asset.name}</h1>
                <p className="text-sm text-muted">{subline(asset, detail)}</p>
              </div>
            </div>
            {quote ? (
              <div className="mt-5">
                <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                  {formatUsd(quote.priceUsd)}
                </p>
                <p className="text-sm text-muted tabular-nums">{formatNgn(quote.priceNgn)}</p>
                <p
                  className={`mt-1 text-sm font-semibold tabular-nums ${
                    change ? (up ? "text-brand" : "text-down") : "text-muted"
                  }`}
                >
                  {change ? `${up ? "+" : "−"}${formatUsd(Math.abs(change.abs))} (${formatPct(change.pct)})` : "–"}
                  <span className="font-normal text-muted"> {rangeLabel}</span>
                </p>
              </div>
            ) : detailFailed ? (
              <div
                role="alert"
                className="mt-5 space-y-3 rounded-card border border-line bg-surface px-4 py-6 text-center"
              >
                <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-2" aria-hidden="true">
                <span className="block h-10 w-44 animate-pulse rounded bg-line" />
                <span className="block h-4 w-28 animate-pulse rounded bg-line" />
                <span className="block h-4 w-36 animate-pulse rounded bg-line" />
              </div>
            )}
          </header>

          <section
            aria-label="Price chart"
            aria-busy={chartLoading}
            className="rounded-card border border-line bg-surface p-3"
          >
            <div className="relative">
              {chart ? (
                <>
                  <div className={chartLoading ? "opacity-60 transition-opacity" : "transition-opacity"}>
                    <PriceChart points={chart.prices} intraday={chart.range === "1D" || chart.range === "1W"} />
                  </div>
                  {change && (
                    <p className="sr-only">
                      {asset.name} {rangeLabel}: {up ? "up" : "down"} {Math.abs(change.pct).toFixed(2)}%.
                    </p>
                  )}
                </>
              ) : chartFailed ? (
                <div className="flex h-56 flex-col items-center justify-center gap-3 md:h-72">
                  <p className="text-sm text-muted">The chart is unavailable right now.</p>
                  <button
                    type="button"
                    onClick={retry}
                    className="min-h-11 rounded-button border border-line px-4 text-sm font-semibold"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="h-56 animate-pulse rounded-button bg-bg md:h-72" aria-hidden="true" />
              )}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1" role="group" aria-label="Chart range">
              {RANGES.map(({ range: r }) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  onClick={() => selectRange(r)}
                  className="min-h-11 rounded-chip text-sm font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-surface"
                >
                  {r}
                </button>
              ))}
            </div>
            {/* Attribution notice from lightweight-charts' NOTICE file (Apache-2.0), with the required link. */}
            <p className="mt-1 px-1 text-[11px] text-muted">
              Chart: TradingView Lightweight Charts™, Copyright (с) 2025 TradingView, Inc.{" "}
              <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline">
                tradingview.com
              </a>
            </p>
          </section>

          {asset.kind !== "cash" &&
            (fairFailed && !fairPrice ? (
              <section aria-label="Fair price check" className="rounded-card border border-line bg-surface px-4 py-4">
                <h2 className="font-semibold">Can&apos;t verify price right now</h2>
              </section>
            ) : (
              <FairPriceCard fairPrice={fairPrice} marketOpen={marketOpen} />
            ))}

          <AssetDetails detail={detail} mint={asset.solanaMint} />
        </div>

        <aside className="hidden md:block">
          <div className="sticky top-10">
            <BuyPanel asset={asset} quote={quote} fairPrice={asset.kind === "cash" ? null : fairPrice} />
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled
            className="min-h-12 rounded-button border border-line-strong bg-surface font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            Sell
          </button>
          <button
            type="button"
            disabled
            className="min-h-12 rounded-button bg-ink text-sm font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            Connect wallet to buy
          </button>
        </div>
      </div>
    </>
  );
}

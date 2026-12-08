"use client";

import { useEffect, useMemo, useState } from "react";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import type { CatalogRow } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";
import { pollWhileVisible } from "@/lib/poll";
import { AssetRow, AssetRowSkeleton } from "./AssetRow";
import { ComingSoonNgx } from "./ComingSoonNgx";
import { MarketBanner } from "./MarketBanner";

type Filter = AssetKind | "all" | "bigtech";

const CHIPS: { label: string; filter: Filter }[] = [
  { label: "All", filter: "all" },
  { label: "Stocks", filter: "stock" },
  { label: "ETFs", filter: "etf" },
  { label: "Gold", filter: "commodity" },
];

// Collections from Owo App.dc.html, filled from the live catalogue so their counts are real.
const BIG_TECH = new Set(["apple", "nvidia", "microsoft", "alphabet", "amazon", "meta", "tesla"]);
const COLLECTIONS: { filter: Filter; name: string; unit: [string, string]; className: string }[] = [
  { filter: "bigtech", name: "Big Tech", unit: ["stock", "stocks"], className: "bg-night text-surface" },
  { filter: "etf", name: "Index funds", unit: ["fund", "funds"], className: "bg-[#1F3A8A] text-surface" },
  { filter: "commodity", name: "Gold", unit: ["gold fund", "gold funds"], className: "bg-[#EAD9A6] text-[#2B2208]" },
];
const inFilter = (a: CatalogRow, f: Filter) => f === "all" || (f === "bigtech" ? BIG_TECH.has(a.id) : a.kind === f);
const TITLES: Record<Filter, string> = { all: "All assets", stock: "Stocks", etf: "ETFs", commodity: "Gold", cash: "Dollars", bigtech: "Big Tech" };

const SORTS = {
  featured: "Featured",
  popular: "Popular",
  movers: "Biggest movers",
  az: "A–Z",
} as const;
type Sort = keyof typeof SORTS;

/** Featured keeps the server's order (the curated 11, then the rest by 24h volume). */
function sortRows(rows: CatalogRow[], sort: Sort): CatalogRow[] {
  if (sort === "featured") return rows;
  const by = {
    popular: (a: CatalogRow, b: CatalogRow) => (b.volume24hUsd ?? -1) - (a.volume24hUsd ?? -1),
    movers: (a: CatalogRow, b: CatalogRow) => Math.abs(b.quote.change24hPct ?? 0) - Math.abs(a.quote.change24hPct ?? 0),
    az: (a: CatalogRow, b: CatalogRow) => a.name.localeCompare(b.name),
  }[sort];
  return [...rows].sort(by);
}

const REFRESH_MS = 30_000;

/** Returns null on any failure; the reason is logged on the server, never shown here. */
async function fetchAssets(): Promise<CatalogRow[] | null> {
  try {
    const res = await fetch("/api/assets");
    if (!res.ok) return null;
    return ((await res.json()).assets as CatalogRow[]).filter((a) => a.listed); // unlisted = held-only, not on Explore
  } catch {
    return null;
  }
}

export function ExploreView() {
  // Old prices stay on screen while a refresh is in flight, so there is no flicker.
  const [assets, setAssets] = useState<CatalogRow[] | null>(null);
  const [lastFetchFailed, setLastFetchFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("featured");

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const result = await fetchAssets();
      if (cancelled) return;
      if (result) setAssets(result);
      setLastFetchFailed(!result);
    };
    const stop = pollWhileVisible(() => void refresh(), REFRESH_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [attempt]);

  const status = assets ? "ready" : lastFetchFailed ? "error" : "loading";

  const visible = useMemo(() => {
    if (!assets) return [];
    const q = search.trim().toLowerCase();
    const rows = assets.filter(
      (a) => inFilter(a, filter) && (!q || a.name.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q)),
    );
    return sortRows(rows, sort);
  }, [assets, filter, search, sort]);

  const retry = () => {
    setLastFetchFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <div className="flex flex-col gap-5">
      <label className="flex h-12 items-center gap-2.5 rounded-button border border-field bg-surface px-4 focus-within:border-brand focus-within:outline-2 focus-within:outline-brand">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666C68" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="sr-only">Search</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search stocks, ETFs, gold"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle"
        />
      </label>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
        {CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            aria-pressed={filter === chip.filter}
            onClick={() => setFilter(chip.filter)}
            className="min-h-11 shrink-0 rounded-chip border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface md:min-h-[34px]"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <MarketBanner />

      {assets && (
        <div className="grid grid-cols-3 gap-2 md:gap-3" role="group" aria-label="Collections">
          {COLLECTIONS.map((c) => {
            const n = assets.filter((a) => inFilter(a, c.filter)).length;
            return (
              <button
                key={c.name}
                type="button"
                aria-pressed={filter === c.filter}
                onClick={() => setFilter(filter === c.filter ? "all" : c.filter)}
                className={`flex min-h-24 flex-col items-start justify-between gap-4 rounded-2xl border-2 border-transparent p-3 text-left md:min-h-32 md:gap-10 md:p-[18px] transition-transform hover:-translate-y-0.5 aria-pressed:border-brand ${c.className}`}
              >
                <span className="text-[15px] leading-tight font-semibold tracking-[-0.02em] md:text-lg">{c.name}</span>
                <span className="text-xs opacity-75 md:text-[13px]">
                  {n} {c.unit[n === 1 ? 0 : 1]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {status === "ready" && lastFetchFailed && (
        <p role="status" className="text-sm text-muted">
          Prices may be delayed. We&apos;ll keep trying.
        </p>
      )}

      <section aria-label="Assets" aria-busy={status === "loading"} className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-2.5 md:px-[22px] md:pt-5">
        <h2 className="flex items-baseline gap-2.5 text-lg font-semibold tracking-[-0.02em]">
          {TITLES[filter]}
          <span className="font-mono text-xs font-normal tracking-normal text-subtle" aria-live="polite">
            {status === "ready" ? `${visible.length} ${visible.length === 1 ? "asset" : "assets"}` : ""}
          </span>
        </h2>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          Sort
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="min-h-11 rounded-[10px] border border-field bg-surface px-3 text-[13px] font-medium text-ink md:min-h-[34px]"
          >
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
        {status === "loading" && (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {Array.from({ length: 6 }, (_, i) => (
              <AssetRowSkeleton key={i} />
            ))}
          </ul>
        )}

        {status === "error" && (
          <div role="alert" className="space-y-3 px-4 py-8 text-center">
            <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
            <button type="button" onClick={retry} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
              Retry
            </button>
          </div>
        )}

        {status === "ready" && visible.length === 0 && (
          <div className="space-y-3 px-4 py-8 text-center">
            <p className="font-semibold">No matches{search.trim() ? ` for “${search.trim()}”` : ""}.</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
              className="min-h-11 rounded-button border border-line px-5 font-semibold"
            >
              Clear search
            </button>
          </div>
        )}

        {status === "ready" && visible.length > 0 && (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {visible.map((a) => (
              <AssetRow key={a.id} asset={a} />
            ))}
          </ul>
        )}
      </section>

      <ComingSoonNgx />
    </div>
  );
}

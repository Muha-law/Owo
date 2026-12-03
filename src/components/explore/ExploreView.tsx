"use client";

import { useEffect, useMemo, useState } from "react";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";
import { pollWhileVisible } from "@/lib/poll";
import { AssetRow, AssetRowSkeleton } from "./AssetRow";
import { ComingSoonNgx } from "./ComingSoonNgx";
import { MarketBanner } from "./MarketBanner";

const CHIPS: { label: string; kind: AssetKind | null }[] = [
  { label: "All", kind: null },
  { label: "Stocks", kind: "stock" },
  { label: "ETFs", kind: "etf" },
  { label: "Gold", kind: "commodity" },
];

const REFRESH_MS = 30_000;

/** Returns null on any failure; the reason is logged on the server, never shown here. */
async function fetchAssets(): Promise<AssetWithQuote[] | null> {
  try {
    const res = await fetch("/api/assets");
    if (!res.ok) return null;
    return (await res.json()).assets;
  } catch {
    return null;
  }
}

export function ExploreView() {
  // Old prices stay on screen while a refresh is in flight, so there is no flicker.
  const [assets, setAssets] = useState<AssetWithQuote[] | null>(null);
  const [lastFetchFailed, setLastFetchFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<AssetKind | null>(null);
  const [search, setSearch] = useState("");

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
    return assets.filter(
      (a) => (!kind || a.kind === kind) && (!q || a.name.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q)),
    );
  }, [assets, kind, search]);

  const retry = () => {
    setLastFetchFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <div className="mt-5 space-y-4">
      <label className="block">
        <span className="sr-only">Search</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search stocks, ETFs, gold"
          className="h-12 w-full rounded-button border border-line bg-surface px-4 text-base placeholder:text-muted focus:border-brand focus:outline-2 focus:outline-brand/30"
        />
      </label>

      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filter by category">
        {CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            aria-pressed={kind === chip.kind}
            onClick={() => setKind(chip.kind)}
            className="min-h-11 shrink-0 rounded-chip border border-line bg-surface px-4 text-sm font-semibold text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <MarketBanner />

      {status === "ready" && lastFetchFailed && (
        <p role="status" className="text-sm text-muted">
          Prices may be delayed. We&apos;ll keep trying.
        </p>
      )}

      <section aria-label="Assets" aria-busy={status === "loading"} className="overflow-hidden rounded-card border border-line bg-surface">
        {status === "loading" && (
          <ul className="divide-y divide-line">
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
                setKind(null);
              }}
              className="min-h-11 rounded-button border border-line px-5 font-semibold"
            >
              Clear search
            </button>
          </div>
        )}

        {status === "ready" && visible.length > 0 && (
          <ul className="divide-y divide-line">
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

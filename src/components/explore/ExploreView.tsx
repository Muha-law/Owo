"use client";

import { useEffect, useMemo, useState } from "react";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";
import { AssetRow, AssetRowSkeleton } from "./AssetRow";
import { MarketBanner } from "./MarketBanner";

const CHIPS: { label: string; kind: AssetKind | null }[] = [
  { label: "All", kind: null },
  { label: "Stocks", kind: "stock" },
  { label: "ETFs", kind: "etf" },
  { label: "Gold", kind: "commodity" },
];

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; assets: AssetWithQuote[] };

async function fetchAssets(): Promise<Load> {
  try {
    const res = await fetch("/api/assets");
    const body = await res.json();
    if (!res.ok) return { status: "error", message: body?.error?.message ?? "Could not load prices." };
    return { status: "ready", assets: body.assets };
  } catch {
    return { status: "error", message: "Could not reach the server. Check your connection." };
  }
}

export function ExploreView() {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<AssetKind | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchAssets().then((result) => !cancelled && setLoad(result));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const visible = useMemo(() => {
    if (load.status !== "ready") return [];
    const q = search.trim().toLowerCase();
    return load.assets.filter(
      (a) => (!kind || a.kind === kind) && (!q || a.name.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q)),
    );
  }, [load, kind, search]);

  const retry = () => {
    setLoad({ status: "loading" });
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

      <section aria-label="Assets" aria-busy={load.status === "loading"} className="rounded-card border border-line bg-surface">
        {load.status === "loading" && (
          <ul className="divide-y divide-line">
            {Array.from({ length: 6 }, (_, i) => (
              <AssetRowSkeleton key={i} />
            ))}
          </ul>
        )}

        {load.status === "error" && (
          <div role="alert" className="space-y-3 px-4 py-8 text-center">
            <p className="font-semibold">Prices are unavailable right now.</p>
            <p className="text-sm text-muted">{load.message}</p>
            <button type="button" onClick={retry} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
              Try again
            </button>
          </div>
        )}

        {load.status === "ready" && visible.length === 0 && (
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

        {load.status === "ready" && visible.length > 0 && (
          <ul className="divide-y divide-line">
            {visible.map((a) => (
              <AssetRow key={a.id} asset={a} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

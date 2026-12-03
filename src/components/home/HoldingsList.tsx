import Link from "next/link";
import { AssetTile } from "@/components/asset/AssetTile";
import { formatHolding, formatMoney, formatPct, type DisplayCurrency } from "@/lib/format";
import type { Holding } from "@/lib/portfolio/value";

export function HoldingsList({ holdings, currency }: { holdings: Holding[]; currency: DisplayCurrency }) {
  return (
    <section aria-labelledby="holdings-heading" className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-center justify-between px-4 pt-4 pb-2 md:px-5">
        <h2 id="holdings-heading" className="font-display text-lg font-bold">
          Holdings
        </h2>
        <span className="hidden text-xs text-muted md:block">24h</span>
      </div>
      <ul>
        {holdings.map((h) => {
          const pct = h.asset.quote.change24hPct;
          return (
            <li key={h.asset.id} className="border-t border-line first:border-t-0">
              <Link
                href={`/asset/${h.asset.id}`}
                className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-bg md:grid md:grid-cols-[minmax(0,2fr)_1fr_1fr_90px] md:px-5"
              >
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <AssetTile tile={h.asset.tile} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{h.asset.name}</span>
                    <span className="block text-sm text-muted tabular-nums md:hidden">
                      {formatHolding(h.amount, h.asset.kind, h.asset.ticker)}
                    </span>
                    <span className="hidden text-sm text-muted md:block">{h.asset.ticker}</span>
                  </span>
                </span>
                <span className="hidden text-sm text-muted tabular-nums md:block">
                  {formatHolding(h.amount, h.asset.kind, h.asset.ticker)}
                </span>
                <span className="text-right md:contents">
                  <span className="block font-semibold tabular-nums md:text-right">
                    {formatMoney(currency === "NGN" ? h.valueNgn : h.valueUsd, currency)}
                  </span>
                  <span
                    className={`block text-sm tabular-nums md:text-right ${
                      pct === null ? "text-muted" : pct >= 0 ? "text-brand" : "text-down"
                    }`}
                  >
                    {pct === null ? "–" : formatPct(pct)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function EmptyPortfolio({ onAddMoney }: { onAddMoney: () => void }) {
  return (
    <section className="rounded-card border border-line bg-surface px-5 py-8 text-center">
      <h2 className="font-display text-lg font-bold">Your portfolio is empty</h2>
      <p className="mt-1 text-sm text-muted">Add dollars to get started.</p>
      <button
        type="button"
        onClick={onAddMoney}
        className="mt-4 min-h-12 rounded-button bg-ink px-6 font-semibold text-surface"
      >
        Add money
      </button>
    </section>
  );
}

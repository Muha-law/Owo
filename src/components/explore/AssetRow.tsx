import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";

const KIND_LABEL: Record<AssetKind, string> = { stock: "Stock", etf: "ETF", commodity: "Gold", cash: "Dollar" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-sm text-muted">–</span>;
  const up = pct >= 0;
  return (
    <span className={`text-sm font-semibold ${up ? "text-brand" : "text-down"}`}>
      <span className="sr-only">{up ? "Up" : "Down"} </span>
      {up ? "+" : "−"}
      {Math.abs(pct).toFixed(2)}%<span className="sr-only"> in 24 hours</span>
    </span>
  );
}

export function AssetRow({ asset }: { asset: AssetWithQuote }) {
  const { quote, tile } = asset;
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-button font-display text-sm font-extrabold"
        style={{ backgroundColor: tile.bg, color: tile.fg }}
      >
        {tile.mark}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{asset.name}</p>
        <p className="text-sm text-muted">
          {KIND_LABEL[asset.kind]} · {asset.ticker}
        </p>
      </div>
      <div className="text-right">
        <p className="font-display font-bold tabular-nums">{quote.priceUsd === null ? "–" : usd.format(quote.priceUsd)}</p>
        <p className="text-xs text-muted tabular-nums">{quote.priceNgn === null ? "" : ngn.format(quote.priceNgn)}</p>
        <Change pct={quote.change24hPct} />
      </div>
    </li>
  );
}

export function AssetRowSkeleton() {
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3" aria-hidden="true">
      <span className="size-11 shrink-0 animate-pulse rounded-button bg-line" />
      <div className="flex-1 space-y-2">
        <span className="block h-4 w-28 animate-pulse rounded bg-line" />
        <span className="block h-3 w-20 animate-pulse rounded bg-line" />
      </div>
      <span className="h-4 w-16 animate-pulse rounded bg-line" />
    </li>
  );
}

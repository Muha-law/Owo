import Link from "next/link";
import type { AssetWithQuote, CatalogRow } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";
import { formatNgn, formatPct, formatUsd } from "@/lib/format";
import { AssetTile } from "@/components/asset/AssetTile";

export const KIND_LABEL: Record<AssetKind, string> = { stock: "Stock", etf: "ETF", commodity: "Gold", cash: "Dollar" };

function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-sm text-muted">–</span>;
  const up = pct >= 0;
  return (
    <span className={`text-sm font-semibold ${up ? "text-brand" : "text-down"}`}>
      <span className="sr-only">{up ? "Up" : "Down"} </span>
      {formatPct(pct)}
      <span className="sr-only"> in 24 hours</span>
    </span>
  );
}

export function AssetRow({ asset }: { asset: AssetWithQuote & Partial<Pick<CatalogRow, "liquidityLabel">> }) {
  const { quote } = asset;
  return (
    <li>
      <Link
        href={`/asset/${asset.id}`}
        className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-bg focus-visible:bg-bg"
      >
        <AssetTile asset={asset} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{asset.name}</p>
          <p className="text-sm text-muted">
            {KIND_LABEL[asset.kind]} · {asset.ticker}
            {asset.liquidityLabel === "Thin" && (
              // Same pill as the asset page's liquidity label.
              <span className="ml-1.5 rounded-chip bg-down-soft px-2 py-0.5 text-xs font-semibold text-down">
                Thin<span className="sr-only"> liquidity</span>
              </span>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display font-bold tabular-nums">{formatUsd(quote.priceUsd)}</p>
          <p className="text-xs text-muted tabular-nums">{quote.priceNgn === null ? "" : formatNgn(quote.priceNgn)}</p>
          <Change pct={quote.change24hPct} />
        </div>
      </Link>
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

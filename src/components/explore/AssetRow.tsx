import Link from "next/link";
import type { AssetWithQuote, CatalogRow } from "@/lib/assets/quotes";
import type { AssetKind } from "@/lib/assets/registry";
import { formatNgn, formatPct, formatUsd } from "@/lib/format";
import { AssetTile } from "@/components/asset/AssetTile";

export const KIND_LABEL: Record<AssetKind, string> = { stock: "Stock", etf: "ETF", commodity: "Gold", cash: "Dollar" };

function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-xs text-subtle">–</span>;
  const up = pct >= 0;
  return (
    <span className={`text-xs font-medium ${up ? "text-brand" : "text-down"}`}>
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
        className="flex min-h-16 items-center gap-3 px-4 py-3 tabular-nums hover:bg-hover focus-visible:bg-hover md:px-[22px]"
      >
        <AssetTile asset={asset} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{asset.name}</p>
          <p className="text-xs text-subtle">
            {asset.ticker} · {KIND_LABEL[asset.kind]}
            {asset.liquidityLabel === "Thin" && (
              // Same pill as the asset page's liquidity label.
              <span className="ml-1.5 rounded-chip bg-down-soft px-2 py-0.5 text-[11px] font-semibold text-down">
                Thin<span className="sr-only"> liquidity</span>
              </span>
            )}
          </p>
        </div>
        <div className="flex min-w-[90px] flex-col items-end">
          <p className="text-sm font-semibold">{formatUsd(quote.priceUsd)}</p>
          {quote.priceNgn !== null && <p className="text-[11px] text-subtle">{formatNgn(quote.priceNgn)}</p>}
          <Change pct={quote.change24hPct} />
        </div>
      </Link>
    </li>
  );
}

export function AssetRowSkeleton() {
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3" aria-hidden="true">
      <span className="size-9 shrink-0 animate-pulse rounded-[9px] bg-line" />
      <div className="flex-1 space-y-2">
        <span className="block h-4 w-28 animate-pulse rounded bg-line" />
        <span className="block h-3 w-20 animate-pulse rounded bg-line" />
      </div>
      <span className="h-4 w-16 animate-pulse rounded bg-line" />
    </li>
  );
}

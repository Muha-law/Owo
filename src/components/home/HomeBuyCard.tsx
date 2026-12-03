"use client";

import { AssetTile } from "@/components/asset/AssetTile";
import { TradeForm } from "@/components/trade/TradeForm";
import { useIsDesktop } from "@/components/ui/useIsDesktop";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import { formatUsd } from "@/lib/format";

/** Desktop quick buy (Desktop.dc.html): the same buy flow as /buy/[id]. */
export function HomeBuyCard({ asset, address, readOnly }: { asset: AssetWithQuote; address: string | null; readOnly: boolean }) {
  // Desktop only: on phones the aside is hidden, and a mounted form would still poll quotes.
  if (!useIsDesktop()) return null;
  return (
    <section aria-label={`Buy ${asset.name}`} className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-surface p-5">
      <div className="flex items-center gap-2.5">
        <AssetTile tile={asset.tile} size="sm" />
        <span className="flex flex-col">
          <span className="text-[15px] font-semibold">Buy {asset.name}</span>
          <span className="text-xs text-muted tabular-nums">{formatUsd(asset.quote.priceUsd)} per share</span>
        </span>
      </div>
      <TradeForm asset={asset} side="buy" variant="panel" address={address} readOnly={readOnly} />
    </section>
  );
}

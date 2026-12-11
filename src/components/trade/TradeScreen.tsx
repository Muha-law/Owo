"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Asset } from "@/lib/assets/registry";
import { AssetTile } from "@/components/asset/AssetTile";
import { devViewAddress } from "@/lib/dev/viewAddress";
import type { TradeSide } from "@/lib/trade/quote";
import { AuthHold } from "@/components/auth/AuthHold";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { TradeForm } from "./TradeForm";

export function TradeScreenSkeleton() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-[18px]" aria-busy="true" role="status" aria-label="Loading">
      <span className="block h-10 w-40 animate-pulse rounded-button bg-line" />
      <span className="block h-28 animate-pulse rounded-card bg-line" />
      <span className="block h-48 animate-pulse rounded-[20px] bg-line" />
    </div>
  );
}

/** Mobile /buy/[id] and /sell/[id] (Buy.dc.html). On desktop the same form sits centred. */
export function TradeScreen({ asset, side }: { asset: Asset; side: TradeSide }) {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  if (holding) {
    return (
      <AuthHold>
        <TradeScreenSkeleton />
      </AuthHold>
    );
  }
  return (
    <div className="mx-auto flex max-w-md flex-col gap-[18px]">
      <header className="flex items-center gap-3">
        <Link
          href={`/asset/${asset.id}`}
          aria-label="Back"
          className="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-ink"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
        <AssetTile asset={asset} size="sm" />
        <h1 className="text-lg font-semibold tracking-[-0.02em]">
          {side === "buy" ? "Buy" : "Sell"} {asset.name}
        </h1>
      </header>
      {viewAddress && (
        <p className="rounded-button border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          Read-only view (development only): quotes and orders are real, signing is off.
        </p>
      )}
      <TradeForm asset={asset} side={side} variant="page" address={viewAddress ?? session.address} readOnly={!!viewAddress} />
    </div>
  );
}

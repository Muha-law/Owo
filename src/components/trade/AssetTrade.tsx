"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Asset } from "@/lib/assets/registry";
import { getJson } from "@/lib/getJson";
import { useSession } from "@/components/auth/session";
import { useIsDesktop } from "@/components/ui/useIsDesktop";
import { TradeForm } from "./TradeForm";

/** Whether the logged-in wallet holds this asset: Sell is hidden otherwise. */
function useHeld(assetId: string, address: string | null): boolean {
  const [held, setHeld] = useState<{ address: string; held: boolean } | null>(null);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    getJson<{ balances: Record<string, number> }>(`/api/wallet/${address}/balances`).then(
      (res) => !cancelled && res && setHeld({ address, held: (res.balances[assetId] ?? 0) > 0 })
    );
    return () => {
      cancelled = true;
    };
  }, [assetId, address]);
  return !!held && held.address === address && held.held;
}

/** Desktop right column of the asset page (mounted only at desktop widths, so phones don't poll quotes). */
export function AssetTradePanel({ asset }: { asset: Asset }) {
  return useIsDesktop() ? <TradePanel asset={asset} /> : null;
}

function TradePanel({ asset }: { asset: Asset }) {
  const session = useSession();
  const held = useHeld(asset.id, session.address);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const current = held ? side : "buy";
  return (
    <section aria-label={`Trade ${asset.name}`} className="rounded-card border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">
          {current === "buy" ? "Buy" : "Sell"} {asset.name}
        </h2>
        {held && (
          <div className="flex rounded-chip bg-bg p-[3px] text-xs font-semibold" role="group" aria-label="Buy or sell">
            {(["buy", "sell"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={current === s}
                onClick={() => setSide(s)}
                className="rounded-chip px-3 py-1.5 capitalize text-muted aria-pressed:bg-ink aria-pressed:text-surface"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-4">
        <TradeForm key={current} asset={asset} side={current} variant="panel" address={session.address} />
      </div>
    </section>
  );
}

/** Mobile bottom bar: Buy always; Sell only for assets the user holds. */
export function AssetTradeBar({ asset }: { asset: Asset }) {
  const session = useSession();
  const held = useHeld(asset.id, session.address);
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
      <div className={`grid gap-3 ${held ? "grid-cols-2" : "grid-cols-1"}`}>
        {held && (
          <Link href={`/sell/${asset.id}`} className="flex min-h-12 items-center justify-center rounded-button border border-line-strong bg-surface font-semibold text-ink">
            Sell
          </Link>
        )}
        <Link
          href={session.authenticated ? `/buy/${asset.id}` : "/welcome"}
          className="flex min-h-12 items-center justify-center rounded-button bg-ink font-semibold text-surface"
        >
          {session.authenticated ? `Buy ${asset.name}` : "Log in to buy"}
        </Link>
      </div>
    </div>
  );
}

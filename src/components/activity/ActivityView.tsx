"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AssetTile } from "@/components/asset/AssetTile";
import { AuthHold } from "@/components/auth/AuthHold";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";
import type { Asset } from "@/lib/assets/registry";
import type { ActivityItem } from "@/lib/solana/activity";

type Item = ActivityItem & { asset: Pick<Asset, "id" | "name" | "tile"> };
import { shortAddress } from "@/lib/solana/address";

const sharesFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4, minimumFractionDigits: 4 });
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function ActivitySkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading activity">
      <span className="block h-9 w-36 animate-pulse rounded-button bg-line" />
      {[0, 1, 2].map((i) => (
        <span key={i} className="block h-[61px] animate-pulse rounded-2xl bg-line" />
      ))}
    </div>
  );
}

/** Buys and sells read from the chain, newest first. */
export function ActivityView() {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = holding ? null : (viewAddress ?? session.address);
  const [data, setData] = useState<{ address: string; items: Item[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    getJson<{ items: Item[] }>(`/api/wallet/${address}/activity`).then(
      (res) => !cancelled && setData({ address, items: res?.items ?? null })
    );
    return () => {
      cancelled = true;
    };
  }, [address, attempt]);

  if (holding) {
    return (
      <AuthHold>
        <ActivitySkeleton />
      </AuthHold>
    );
  }
  const current = data && data.address === address ? data : null;

  return (
    <div className="flex flex-col gap-[18px] md:gap-6">
      <h1 className="font-display text-[22px] font-extrabold md:text-[28px] md:tracking-[-0.6px]">Activity</h1>
      {viewAddress && (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          Read-only view of {shortAddress(viewAddress)} (development only)
        </p>
      )}
      {!address ? (
        <p className="rounded-[20px] border border-line bg-surface px-4 py-6 text-center text-sm text-muted">Setting up your wallet…</p>
      ) : !current ? (
        <ActivitySkeleton />
      ) : current.items === null ? (
        <div role="alert" className="space-y-3 rounded-[20px] border border-line bg-surface px-4 py-6 text-center">
          <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
            Retry
          </button>
        </div>
      ) : current.items.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-[20px] border border-line bg-surface px-6 py-10 text-center">
          <h2 className="font-display text-lg font-bold">No trades yet</h2>
          <p className="text-sm text-muted">Your buys and sells will show up here.</p>
          <Link href="/explore" className="mt-3 flex min-h-12 items-center rounded-2xl bg-ink px-6 font-semibold text-surface">
            Explore assets
          </Link>
        </section>
      ) : (
        <ul className="rounded-[20px] border border-line bg-surface px-4 md:px-5">
          {current.items.map((item) => {
            const { asset } = item;
            const bought = item.side === "buy";
            return (
              <li key={item.signature} className="flex min-h-[64px] items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                <AssetTile asset={asset} size="row" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-semibold">
                    {bought ? "Bought" : "Sold"} {asset.name}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {sharesFmt.format(item.shares)} shares{item.time !== null && ` · ${dateFmt.format(item.time)}`}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5 tabular-nums">
                  <span className={`text-[15px] font-semibold ${bought ? "" : "text-brand"}`}>
                    {bought ? "−" : "+"}
                    {formatUsd(item.usd)}
                  </span>
                  <a
                    href={`https://solscan.io/tx/${item.signature}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-brand underline"
                    aria-label={`View ${bought ? "purchase" : "sale"} of ${asset.name} on Solscan`}
                  >
                    Solscan
                  </a>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

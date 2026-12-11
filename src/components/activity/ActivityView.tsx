"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AssetTile } from "@/components/asset/AssetTile";
import { AuthHold } from "@/components/auth/AuthHold";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { useFlags } from "@/components/layout/useFlags";
import { usePayday } from "@/components/payday/usePayday";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";
import type { Asset } from "@/lib/assets/registry";
import { groupSplits } from "@/lib/payday/split";
import type { ActivityItem } from "@/lib/solana/activity";

type Item = ActivityItem & { asset: Pick<Asset, "id" | "name" | "tile"> };
import { shortAddress } from "@/lib/solana/address";
import { PageHeader } from "@/components/layout/PageHeader";

const sharesFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4, minimumFractionDigits: 4 });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Groups by calendar day (Owo App.dc.html): "Today", "Yesterday", then the date. Items without a time go last. */
export function byDay<T extends { time: number | null }>(items: T[], now = new Date()): { label: string; items: T[] }[] {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const label = (t: number | null) => {
    if (t === null) return "Date unknown";
    const d = new Date(t);
    if (d.toDateString() === now.toDateString()) return "Today";
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return dayFmt.format(d);
  };
  const groups: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const l = label(item.time);
    const last = groups.at(-1);
    if (last?.label === l) last.items.push(item);
    else groups.push({ label: l, items: [item] });
  }
  return groups;
}

export function ActivitySkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" role="status" aria-label="Loading activity">
      <span className="block h-9 w-36 animate-pulse rounded-button bg-line" />
      {[0, 1, 2].map((i) => (
        <span key={i} className="block h-[61px] animate-pulse rounded-2xl bg-line" />
      ))}
    </div>
  );
}

function ActivityRow({ item }: { item: Item }) {
  const { asset } = item;
  const bought = item.side === "buy";
  const sent = item.side === "send";
  const received = item.side === "receive";
  // Earn moves stay your money: no plus or minus sign.
  const earn = item.side === "earn_in" ? "to" : item.side === "earn_out" ? "from" : null;
  const what = earn ? "Earn transfer" : received ? "deposit" : sent ? "withdrawal" : bought ? "purchase" : "sale";
  return (
    <li className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-line-soft px-4 py-3 tabular-nums md:px-[22px]">
      <AssetTile asset={asset} size="row" alone={!!earn} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">
          {earn
            ? `Moved ${formatUsd(item.usd)} ${earn} Earn`
            : received
              ? `Received ${formatUsd(item.usd)} USDC`
            : sent
              ? `Sent ${formatUsd(item.usd)} USDC to ${shortAddress(item.to ?? "")}`
              : `${bought ? "Bought" : "Sold"} ${asset.name}`}
        </span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-subtle">
          <span>
            {item.time !== null && `${timeFmt.format(item.time)} · `}
            {earn ? "Jupiter Lend" : received ? "Deposit" : sent ? "Withdrawal" : `${sharesFmt.format(item.shares)} shares`}
          </span>
          <a
            href={`https://solscan.io/tx/${item.signature}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-6 items-center gap-1 font-mono text-[11px] text-brand hover:underline"
            aria-label={`View ${what}${sent || earn || received ? "" : ` of ${asset.name}`} on Solscan`}
          >
            {item.signature.slice(0, 4)}…{item.signature.slice(-4)}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </a>
        </span>
      </span>
      <span className={`text-sm font-semibold ${bought || sent || earn ? "" : "text-brand"}`}>
        {earn ? "" : bought || sent ? "−" : "+"}
        {formatUsd(item.usd)}
      </span>
    </li>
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
  const flags = useFlags();
  const payday = usePayday(!holding && !viewAddress && !!flags?.payday_enabled); // which transactions were a Payday split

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
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Everything that moved" title="Activity" />
      {viewAddress && (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          Read-only view of {shortAddress(viewAddress)} (development only)
        </p>
      )}
      {!address ? (
        <p className="rounded-card border border-line bg-surface px-4 py-6 text-center text-sm text-muted">Setting up your wallet…</p>
      ) : !current ? (
        <ActivitySkeleton />
      ) : current.items === null ? (
        <div role="alert" className="space-y-3 rounded-card border border-line bg-surface px-4 py-6 text-center">
          <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
            Retry
          </button>
        </div>
      ) : current.items.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface px-6 py-10 text-center">
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Nothing here yet</h2>
          <p className="text-sm text-muted">Your buys, sells and withdrawals will show up here.</p>
          <Link href="/explore" className="mt-3 flex min-h-11 items-center rounded-[10px] bg-ink px-5 text-sm font-semibold text-surface hover:bg-brand">
            Explore assets
          </Link>
        </section>
      ) : (
        <div className="flex flex-col gap-5">
          {byDay(groupSplits(current.items, payday.data?.requests ?? [])).map((group) => (
            <section key={group.label} aria-label={group.label} className="overflow-hidden rounded-card border border-line bg-surface">
              <h2 className="px-4 pt-4 pb-2.5 font-mono text-[11px] font-normal tracking-[0.04em] text-subtle uppercase md:px-[22px]">{group.label}</h2>
              <ul>
                {group.items.map(({ item, split }) =>
                  split ? (
                    <li key={split.id} className="border-t border-line-soft">
                      <p className="px-4 pt-3 pb-2 text-sm font-semibold md:px-[22px]">Payday split: {formatUsd(split.usd)}</p>
                      <ul className="ml-4 border-l border-line md:ml-[22px]">
                        {split.items.map((leg) => (
                          <ActivityRow key={leg.signature} item={leg} />
                        ))}
                      </ul>
                    </li>
                  ) : (
                    <ActivityRow key={item.signature} item={item} />
                  )
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

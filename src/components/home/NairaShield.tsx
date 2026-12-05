"use client";

import { useEffect, useState } from "react";
import type { WalletActivity } from "@/components/home/useActivity";
import { Sparkline } from "@/components/home/Sparkline";
import { formatNgn, formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";
import { nairaShield, type RatePoint } from "@/lib/naira/shield";

const dateFmt = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

/**
 * Naira Shield: today's dollar value in naira, against the same dollars at the rate on the user's first USDC deposit
 * (the oldest "Received" row in Activity), and how far the naira moved in between. A calculation from CoinGecko data.
 */
export function NairaShield({ activity, valueUsd }: { activity: WalletActivity | null; valueUsd: number | null }) {
  const firstTime = activity?.items.filter((i) => i.side === "receive" && i.time !== null).at(-1)?.time ?? null; // newest first
  const funded = activity && firstTime !== null ? { at: firstTime, complete: activity.complete } : null;
  const [fx, setFx] = useState<{ since: number; points: RatePoint[] } | null>(null);
  useEffect(() => {
    if (firstTime === null) return;
    let cancelled = false;
    void getJson<{ points: RatePoint[] }>(`/api/fx/ngn?since=${firstTime}`).then((r) => !cancelled && r && setFx({ since: firstTime, points: r.points }));
    return () => {
      cancelled = true;
    };
  }, [firstTime]);
  const points = fx?.since === firstTime ? fx.points : null;

  const s = funded && points && valueUsd !== null ? nairaShield(points, funded.at, valueUsd) : null;
  if (!s || !funded) return null;
  const moved = Math.abs(s.nairaChangePct);
  const how = moved < 0.05 ? "has barely moved" : s.nairaChangePct < 0 ? `has lost ${moved.toFixed(1)}%` : `has gained ${moved.toFixed(1)}%`;

  return (
    <section aria-labelledby="shield-title" className="rounded-[20px] border border-line bg-surface p-4 md:p-5">
      <h2 id="shield-title" className="text-lg font-semibold tracking-[-0.02em]">
        Naira Shield
      </h2>
      <p className="mt-1.5 text-sm text-ink-2">
        Your {formatUsd(valueUsd)} is worth <strong>{formatNgn(s.ngnNow)}</strong> today. On {dateFmt.format(funded.at)}, when you
        first added money{funded.complete ? "" : " (the earliest we can see)"}, the same dollars were worth{" "}
        <strong>{formatNgn(s.ngnThen)}</strong>. Since then the naira {how} against the dollar.
      </p>
      <div className="mt-3">
        <div className="flex justify-between text-xs text-muted tabular-nums">
          <span>₦{s.rateThen.toFixed(2)} per $1 then</span>
          <span>₦{s.rateNow.toFixed(2)} now</span>
        </div>
        <Sparkline points={s.since} label={`Naira per dollar from ${dateFmt.format(funded.at)} to today`} className="mt-1 h-12 w-full text-brand" />
      </div>
      <p className="mt-2 text-xs text-muted">
        Calculated from CoinGecko&apos;s USDC price in naira. Total value only; not a forecast.
      </p>
    </section>
  );
}

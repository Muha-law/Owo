"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { useEarnSummary } from "@/components/earn/useEarn";
import { firstBuys, useActivity } from "@/components/home/useActivity";
import { usePortfolio } from "@/components/home/usePortfolio";
import { AssetTile } from "@/components/asset/AssetTile";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { formatNgn, formatPct, formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";
import type { PricePoint } from "@/lib/portfolio/value";
import { dividendSharesInWindow, weeklyRecap, type Recap } from "@/lib/weekly/recap";

const WEEK_MS = 7 * 86_400_000;
const dateFmt = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short" });

export function WeeklySkeleton() {
  return <span className="block h-[70vh] animate-pulse rounded-card bg-line" aria-busy="true" role="status" aria-label="Loading your week" />;
}

/** The card URL: percentages and a trade count only, never amounts or the wallet. */
function cardUrl(r: Recap): string {
  const q = new URLSearchParams();
  if (r.portfolioPct !== null) q.set("p", r.portfolioPct.toFixed(1));
  if (r.nairaPct !== null) q.set("n", r.nairaPct.toFixed(1));
  if (r.driver) {
    q.set("d", r.driver.id);
    q.set("dp", r.driver.pct.toFixed(1));
  }
  q.set("t", String(Math.min(r.trades, 999)));
  if (r.sinceJoined) q.set("s", "1");
  return `/api/weekly/card?${q}`;
}

/** Loads everything the recap needs: holdings and their 1W prices, Earn, Activity, the naira rate. */
function useRecap(address: string | null) {
  const earn = useEarnSummary(address);
  const earnUsd = earn.summary ? Number(earn.summary.assetsRaw) / 1e6 : 0;
  const portfolio = usePortfolio(address, "1W", earnUsd);
  const activity = useActivity(address);
  const buys = useMemo(() => firstBuys(activity), [activity]);
  const [now, setNow] = useState<number | null>(null);
  const [rates, setRates] = useState<[number, number][] | null>(null);
  const [series, setSeries] = useState<{ key: string; prices: Record<string, PricePoint[]> } | null>(null);

  useEffect(() => {
    const t = Date.now();
    let cancelled = false;
    void getJson<{ points: [number, number][] }>(`/api/fx/ngn?since=${t - WEEK_MS}`).then((r) => {
      if (cancelled) return;
      setNow(t);
      setRates(r?.points ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ids = portfolio.holdings?.filter((h) => h.asset.id !== "usdc").map((h) => h.asset.id).join(",") ?? null;
  useEffect(() => {
    if (ids === null) return;
    let cancelled = false;
    void Promise.all(
      (ids ? ids.split(",") : []).map(async (id) => [id, (await getJson<{ prices: PricePoint[] }>(`/api/assets/${id}/chart?range=1W`))?.prices ?? []] as const),
    ).then((pairs) => !cancelled && setSeries({ key: ids, prices: Object.fromEntries(pairs) }));
    return () => {
      cancelled = true;
    };
  }, [ids]);

  const ready = now !== null && rates && activity && portfolio.holdings && series?.key === ids && (earn.summary || earn.failed);
  if (!ready) return { recap: null, failed: portfolio.failed };
  const oldest = activity.items.at(-1)?.time ?? null;
  const joinedAt = activity.complete ? (oldest ?? now) : null;
  const start = joinedAt !== null && joinedAt > now - WEEK_MS ? joinedAt : now - WEEK_MS;
  const recap = weeklyRecap({
    now,
    joinedAt,
    earnUsd,
    aprPercent: earn.summary?.aprPercent ?? null,
    rates,
    tradeTimes: activity.items.filter((i) => (i.side === "buy" || i.side === "sell") && i.time !== null).map((i) => i.time!),
    holdings: portfolio.holdings!.map((h) => {
      const u = portfolio.units?.[h.asset.id];
      return {
        id: h.asset.id,
        name: h.asset.name,
        amount: h.amount,
        prices: h.asset.id === "usdc" ? [[start, 1], [now, 1]] : (series.prices[h.asset.id] ?? []),
        dividendShares: u ? dividendSharesInWindow(u, start, buys?.[h.asset.id] ?? null) : 0,
      };
    }),
  });
  return { recap, failed: false, driverAsset: portfolio.holdings!.find((h) => h.asset.id === recap.driver?.id)?.asset ?? null };
}

function Slide({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="flex h-full w-full shrink-0 snap-center flex-col rounded-[24px] bg-night p-6 text-white md:p-10">
      <p className="font-mono text-xs tracking-[0.04em] text-night-muted uppercase">{eyebrow}</p>
      <h2 className="mt-6 text-[34px] leading-tight font-semibold tracking-[-0.03em] md:text-5xl">{title}</h2>
      <div className="mt-5 flex flex-col gap-3 text-[15px] leading-relaxed text-night-muted">{children}</div>
    </section>
  );
}

const tone = (n: number) => (n >= 0 ? "text-brand-bright" : "text-[#ff8a7a]");

/** owó Weekly: 5 swipeable slides from real data, ending with a shareable card (percentages only). */
export function WeeklyView() {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = holding ? null : (viewAddress ?? session.address);
  const { recap: r, failed, driverAsset } = useRecap(address);

  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [card, setCard] = useState<{ url: string; file: File | null } | null>(null);
  const url = r ? cardUrl(r) : null;
  const SLIDES = 5;

  // Fetch the image before the Share tap: Safari only opens the share sheet straight from a tap.
  useEffect(() => {
    if (!url || index < SLIDES - 1) return;
    let cancelled = false;
    void fetch(url)
      .then((res) => (res.ok ? res.blob() : null))
      .then((b) => !cancelled && setCard({ url, file: b ? new File([b], "owo-weekly.png", { type: "image/png" }) : null }))
      .catch(() => !cancelled && setCard({ url, file: null }));
    return () => {
      cancelled = true;
    };
  }, [url, index]);

  if (holding) return <AuthHold><WeeklySkeleton /></AuthHold>;
  if (failed) return <p role="alert" className="rounded-[20px] border border-line bg-surface px-4 py-6 text-center">Couldn&apos;t load your week. Try again soon.</p>;
  if (!r || !url) return <WeeklySkeleton />;

  const file = card?.url === url ? card.file : null;
  const canShareFile = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const share = () => {
    if (file && canShareFile) void navigator.share({ files: [file], title: "My owó Weekly" }).catch(() => undefined); // cancelled: nothing to do
  };
  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  const period = r.sinceJoined ? `Since you joined · ${dateFmt.format(r.start)}` : `Your week · ${dateFmt.format(r.start)} to today`;
  const naira = r.nairaPct === null ? null : Math.abs(r.nairaPct) < 0.05 ? "barely moved" : r.nairaPct < 0 ? `lost ${Math.abs(r.nairaPct).toFixed(1)}%` : `gained ${r.nairaPct.toFixed(1)}%`;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <div className="flex items-center justify-between">
        <Link href={viewAddress ? `/?viewAddress=${viewAddress}` : "/"} className="text-sm text-muted">
          ← Home
        </Link>
        <span className="font-mono text-xs text-subtle" aria-live="polite">
          {index + 1} / {SLIDES}
        </span>
      </div>
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex h-[min(68vh,620px)] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        aria-label="owó Weekly"
      >
        <Slide eyebrow={period} title={r.portfolioPct === null ? "Nothing to measure yet" : <span className={tone(r.portfolioPct)}>{formatPct(r.portfolioPct, 1)}</span>}>
          {r.portfolioPct === null ? (
            <p>Add dollars or buy a stock, and next week&apos;s recap will have numbers in it.</p>
          ) : (
            <>
              <p>What your portfolio as it is today ({formatUsd(r.valueUsd)}) did over this period. It&apos;s based on what you hold now, not a return on past trades.</p>
              {r.driver && (
                <p>
                  {driverAsset && (
                    <span className="mr-1.5 inline-flex align-middle">
                      <AssetTile asset={driverAsset} size="xs" />
                    </span>
                  )}
                  <strong className="text-white">{r.driver.name}</strong> moved it most: {formatPct(r.driver.pct, 1)} ({r.driver.usd >= 0 ? "+" : "−"}
                  {formatUsd(Math.abs(r.driver.usd))}).
                </p>
              )}
            </>
          )}
        </Slide>
        <Slide eyebrow="Naira vs dollar" title={naira === null ? "No rate data" : <>The naira {naira}</>}>
          {r.nairaGain !== null && r.valueUsd > 0 && (
            <p>
              {r.nairaGain >= 0.5
                ? <>Holding dollars, your {formatUsd(r.valueUsd)} is worth <strong className="text-white">{formatNgn(r.nairaGain)} more</strong> in naira than at the start.</>
                : r.nairaGain <= -0.5
                  ? <>The naira got stronger, so your {formatUsd(r.valueUsd)} is worth <strong className="text-white">{formatNgn(-r.nairaGain)} less</strong> in naira than at the start. In dollars, nothing changed.</>
                  : <>Your dollars are worth about the same in naira as at the start.</>}
            </p>
          )}
          <p className="text-xs">Calculated from CoinGecko&apos;s USDC price in naira.</p>
        </Slide>
        <Slide eyebrow="Earned" title={<>Interest and dividends</>}>
          <p>
            Earn:{" "}
            {r.earnEstimateUsd === null ? "nothing in Earn this period." : <><strong className="text-white">about {formatUsd(r.earnEstimateUsd)}</strong>, an estimate at today&apos;s rate (Jupiter only reports total earnings).</>}
          </p>
          <p>
            Dividends: <strong className="text-white">{formatUsd(r.dividendsUsd)}</strong> reinvested as extra shares
            {r.dividendsUsd > 0 ? ", from xStocks dividends paid in this period." : ". None of your stocks paid one in this period."}
          </p>
        </Slide>
        <Slide eyebrow="Activity" title={<>{r.trades} {r.trades === 1 ? "trade" : "trades"}</>}>
          <p>{r.trades ? "Buys and sells in this period, from your wallet's history on Solana." : "No buys or sells in this period. Steady is fine too."}</p>
        </Slide>
        <Slide eyebrow="Share" title="Your card">
          {/* eslint-disable-next-line @next/next/no-img-element -- a server-rendered PNG, already sized */}
          <img src={url} alt="Your owó Weekly card: percentages only, no amounts" className="mx-auto h-[min(38vh,340px)] w-auto rounded-xl ring-1 ring-white/20" />
          <p className="text-xs">Percentages only. No amounts, no wallet address.</p>
        </Slide>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={index === 0} onClick={() => go(index - 1)} className="h-11 flex-1 rounded-[10px] border border-line text-sm font-semibold disabled:opacity-40">
          Back
        </button>
        {index < SLIDES - 1 ? (
          <button type="button" onClick={() => go(index + 1)} className="h-11 flex-1 rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Next
          </button>
        ) : canShareFile ? (
          <button type="button" onClick={share} className="h-11 flex-1 rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Share
          </button>
        ) : (
          <a href={url} download="owo-weekly.png" className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Download image
          </a>
        )}
      </div>
    </div>
  );
}

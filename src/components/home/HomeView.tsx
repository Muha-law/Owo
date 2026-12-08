"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { firstName, greeting, useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { EarnCard } from "@/components/earn/EarnCard";
import { useEarnSummary } from "@/components/earn/useEarn";
import { firstBuys, useActivity } from "@/components/home/useActivity";
import { FirstRunGuide } from "@/components/home/FirstRunGuide";
import { NairaShield } from "@/components/home/NairaShield";
import { useDividends } from "@/components/home/useDividends";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import type { ChartRange } from "@/lib/coingecko/charts";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { shortAddress } from "@/lib/solana/address";
import { AddMoneySheet } from "./AddMoneySheet";
import { HomeBuyCard } from "./HomeBuyCard";
import { Allocation, EmptyPortfolio, HoldingsList } from "./HoldingsList";
import { MarketCard } from "./MarketCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { TotalCard } from "./TotalCard";
import { useCurrency } from "./useCurrency";
import { usePortfolio } from "./usePortfolio";

const QUICK_BUY_ID = "apple"; // as in Owo App.dc.html

export function HomeSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" role="status" aria-label="Loading your portfolio">
      <span className="block h-10 w-48 animate-pulse rounded-button bg-line" />
      <span className="block h-64 animate-pulse rounded-card bg-line" />
      <span className="block h-[72px] animate-pulse rounded-2xl bg-line" />
    </div>
  );
}

export function HomeView() {
  const session = useSession();
  const params = useSearchParams();
  const viewAddress = devViewAddress(params.get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = viewAddress ?? session.address;
  const [range, setRange] = useState<ChartRange>("1W");
  const earn = useEarnSummary(holding ? null : address);
  const earnUsd = earn.summary ? Number(earn.summary.assetsRaw) / 1e6 : 0; // USDC, 6 decimals
  const portfolio = usePortfolio(holding ? null : address, range, earnUsd);
  const position = { summary: earn.summary, failed: earn.failed, refresh: () => (earn.reload(), portfolio.retry()) };
  const activity = useActivity(holding ? null : address);
  const buys = useMemo(() => firstBuys(activity), [activity]);
  const [currency, setCurrency] = useCurrency();
  const [addOpen, setAddOpen] = useState(false);
  const dividends = useDividends(address, portfolio.units, portfolio.holdings, buys);

  if (holding) return <AuthHold><HomeSkeleton /></AuthHold>;

  const name = viewAddress ? null : session.displayName;
  const first = firstName(name);
  const hello = greeting(new Date().getHours()); // client-only: Home renders after the session is ready
  const quickBuy = portfolio.assets?.find((a) => a.id === QUICK_BUY_ID) ?? null;
  const openAdd = () => setAddOpen(true);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={first ? `${hello}, ${first}` : hello} title="Portfolio" address={address} />

      {viewAddress && (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          Read-only view of {shortAddress(viewAddress)} (development only)
        </p>
      )}

      <div className="flex flex-col gap-5 min-[1180px]:flex-row min-[1180px]:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {portfolio.failed ? (
            <div role="alert" className="space-y-3 rounded-[20px] border border-line bg-surface px-4 py-6 text-center">
              <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
              <button type="button" onClick={portfolio.retry} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
                Retry
              </button>
            </div>
          ) : !address ? (
            <p className="rounded-[20px] border border-line bg-surface px-4 py-6 text-center text-sm text-muted">
              Setting up your wallet…
            </p>
          ) : (
            <>
              <TotalCard
                totals={portfolio.totals}
                history={portfolio.history}
                historyLoading={portfolio.historyLoading}
                currency={currency}
                onCurrency={setCurrency}
                range={range}
                onRange={setRange}
              />
              <Link
                href={viewAddress ? `/weekly?viewAddress=${viewAddress}` : "/weekly"}
                className="flex items-center justify-between rounded-[20px] border border-line bg-surface px-4 py-3.5 hover:bg-hover md:px-5"
              >
                <span className="flex flex-col">
                  <span className="font-semibold">Your week</span>
                  <span className="text-xs text-muted">owó Weekly: your last 7 days in 5 slides, with a card to share</span>
                </span>
                <span aria-hidden="true" className="text-muted">→</span>
              </Link>
              <NairaShield activity={activity} valueUsd={portfolio.totals?.valueUsd ?? null} />
              <EarnCard address={address} readOnly={!!viewAddress} position={position} />
              {portfolio.holdings === null ? (
                <span className="block h-40 animate-pulse rounded-card bg-line" aria-hidden="true" />
              ) : portfolio.holdings.length || earnUsd > 0 ? (
                <>
                  <Allocation holdings={portfolio.holdings} earnUsd={earnUsd} />
                  {portfolio.holdings.length > 0 && <HoldingsList holdings={portfolio.holdings} currency={currency} dividends={dividends} earnUsd={earnUsd} />}
                </>
              ) : (
                <EmptyPortfolio onAddMoney={openAdd} />
              )}
              <div className="flex items-center justify-between rounded-[20px] border border-line bg-surface px-4 py-3.5 md:px-5">
                <span className="flex flex-col">
                  <span className="font-semibold">Auto-invest</span>
                  <span className="text-xs text-muted">Buy a little every week, automatically</span>
                </span>
                <span className="rounded-chip bg-bg px-2 py-0.5 text-[11px] text-muted">Soon</span>
              </div>
              <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
              {/* signed-in users only; the dev read-only view shows it only with &guide (for screenshots) */}
              <FirstRunGuide address={viewAddress ? (params.has("guide") ? "preview" : null) : session.address} />
            </>
          )}
        </div>

        <aside className="hidden flex-col gap-3 md:flex min-[1180px]:sticky min-[1180px]:top-5 min-[1180px]:w-[340px] min-[1180px]:shrink-0">
          {quickBuy && <HomeBuyCard asset={quickBuy} address={address} readOnly={!!viewAddress} />}
          <MarketCard />
        </aside>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { firstName, greeting, useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { EarnCard } from "@/components/earn/EarnCard";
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
    <div className="space-y-5" aria-busy="true" aria-label="Loading your portfolio">
      <span className="block h-10 w-48 animate-pulse rounded-button bg-line" />
      <span className="block h-64 animate-pulse rounded-card bg-line" />
      <span className="block h-[72px] animate-pulse rounded-2xl bg-line" />
    </div>
  );
}

export function HomeView() {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = viewAddress ?? session.address;
  const [range, setRange] = useState<ChartRange>("1W");
  const portfolio = usePortfolio(holding ? null : address, range);
  const [currency, setCurrency] = useCurrency();
  const [addOpen, setAddOpen] = useState(false);
  const dividends = useDividends(address, portfolio.units, portfolio.holdings);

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
              <NairaShield address={address} valueUsd={portfolio.totals?.valueUsd ?? null} />
              <EarnCard address={address} readOnly={!!viewAddress} />
              {portfolio.holdings === null ? (
                <span className="block h-40 animate-pulse rounded-card bg-line" aria-hidden="true" />
              ) : portfolio.holdings.length ? (
                <>
                  <Allocation holdings={portfolio.holdings} />
                  <HoldingsList holdings={portfolio.holdings} currency={currency} dividends={dividends} />
                </>
              ) : (
                <EmptyPortfolio onAddMoney={openAdd} />
              )}
              <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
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

"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { firstName, greeting, initials, useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import type { ChartRange } from "@/lib/coingecko/charts";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { shortAddress } from "@/lib/solana/address";
import { ActionRow } from "./ActionRow";
import { AddMoneySheet } from "./AddMoneySheet";
import { HomeBuyCard } from "./HomeBuyCard";
import { EmptyPortfolio, HoldingsList } from "./HoldingsList";
import { MarketClosedCard } from "./MarketClosedCard";
import { TotalCard } from "./TotalCard";
import { useCurrency } from "./useCurrency";
import { usePortfolio } from "./usePortfolio";

const QUICK_BUY_ID = "apple"; // as in Desktop.dc.html

export function HomeSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading your portfolio">
      <span className="block h-10 w-48 animate-pulse rounded-button bg-line" />
      <span className="block h-48 animate-pulse rounded-[24px] bg-line" />
      <span className="block h-[72px] animate-pulse rounded-2xl bg-line" />
    </div>
  );
}

const HEADER_BUTTON = "h-11 rounded-xl px-[18px] text-sm font-semibold";

export function HomeView() {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = viewAddress ?? session.address;
  const [range, setRange] = useState<ChartRange>("1W");
  const portfolio = usePortfolio(holding ? null : address, range);
  const [currency, setCurrency] = useCurrency();
  const [addOpen, setAddOpen] = useState(false);

  if (holding) return <AuthHold><HomeSkeleton /></AuthHold>;

  const name = viewAddress ? null : session.displayName;
  const first = firstName(name);
  const hello = greeting(new Date().getHours()); // client-only: Home renders after the session is ready
  const quickBuy = portfolio.assets?.find((a) => a.id === QUICK_BUY_ID) ?? null;
  const openAdd = () => setAddOpen(true);

  return (
    <div className="flex flex-col gap-[18px] md:gap-6">
      {/* Mobile header (Home.dc.html) */}
      <header className="flex items-center gap-2.5 md:hidden">
        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
          {initials(name)}
        </span>
        <h1 className="flex flex-col">
          <span className="text-xs font-normal text-muted">{hello}</span>
          <span className="text-[15px] font-semibold">{first ?? "there"}</span>
        </h1>
      </header>

      {/* Desktop header (Desktop.dc.html) */}
      <header className="hidden flex-wrap items-center justify-between gap-4 md:flex">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] text-muted">{first ? `${hello}, ${first}` : hello}</span>
          <h1 className="font-display text-[28px] font-extrabold tracking-[-0.6px]">Portfolio</h1>
        </div>
        {address && (
          <div className="flex gap-2.5">
            <button type="button" disabled title="Coming soon" className={`${HEADER_BUTTON} border border-line-strong bg-surface text-muted disabled:cursor-not-allowed`}>
              Withdraw <span className="text-xs font-normal">Soon</span>
            </button>
            <button type="button" onClick={openAdd} className={`${HEADER_BUTTON} bg-brand text-surface`}>
              Add money
            </button>
          </div>
        )}
      </header>

      {viewAddress && (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          Read-only view of {shortAddress(viewAddress)} (development only)
        </p>
      )}

      <div className="md:flex md:items-start md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-[18px] md:gap-6">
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
              <ActionRow onAddMoney={openAdd} />
              {portfolio.holdings === null ? (
                <span className="block h-40 animate-pulse rounded-[20px] bg-line" aria-hidden="true" />
              ) : portfolio.holdings.length ? (
                <HoldingsList holdings={portfolio.holdings} currency={currency} />
              ) : (
                <EmptyPortfolio onAddMoney={openAdd} />
              )}
              <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
            </>
          )}
        </div>

        <aside className="hidden w-[340px] shrink-0 flex-col gap-4 md:flex lg:w-[380px]">
          {quickBuy && <HomeBuyCard asset={quickBuy} address={address} readOnly={!!viewAddress} />}
          <MarketClosedCard />
        </aside>
      </div>
    </div>
  );
}

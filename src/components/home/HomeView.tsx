"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { firstName, initials, useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { BuyPanel } from "@/components/asset/BuyPanel";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { shortAddress } from "@/lib/solana/address";
import { ActionRow } from "./ActionRow";
import { AddMoneySheet } from "./AddMoneySheet";
import { EmptyPortfolio, HoldingsList } from "./HoldingsList";
import { TotalCard } from "./TotalCard";
import { useCurrency } from "./useCurrency";
import { usePortfolio } from "./usePortfolio";

const QUICK_BUY_ID = "sp500";

export function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading your portfolio">
      <span className="block h-11 w-48 animate-pulse rounded-button bg-line" />
      <span className="block h-48 animate-pulse rounded-card bg-line" />
      <span className="block h-12 animate-pulse rounded-button bg-line" />
    </div>
  );
}

export function HomeView() {
  const session = useSession();
  const viewAddress = devViewAddress(useSearchParams().get("viewAddress"));
  const holding = useAuthRedirect(viewAddress);
  const address = viewAddress ?? session.address;
  const portfolio = usePortfolio(holding ? null : address);
  const [currency, setCurrency] = useCurrency();
  const [addOpen, setAddOpen] = useState(false);

  if (holding) return <HomeSkeleton />;

  const name = viewAddress ? null : session.displayName;
  const quickBuy = portfolio.assets?.find((a) => a.id === QUICK_BUY_ID) ?? null;
  const loaded = portfolio.holdings !== null;

  return (
    <div className="md:grid md:grid-cols-[minmax(0,1fr)_340px] md:gap-8">
      <div className="space-y-6">
        <header className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-chip bg-brand-soft font-display font-extrabold text-brand"
          >
            {initials(name)}
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-extrabold">
              {name ? `Hi, ${firstName(name)}` : "Hi there"}
            </h1>
            {viewAddress && (
              <p className="text-sm text-muted">Read-only view of {shortAddress(viewAddress)} (dev only)</p>
            )}
          </div>
        </header>

        {portfolio.failed ? (
          <div role="alert" className="space-y-3 rounded-card border border-line bg-surface px-4 py-6 text-center">
            <p className="font-semibold">{UNAVAILABLE_MESSAGE}</p>
            <button type="button" onClick={portfolio.retry} className="min-h-11 rounded-button bg-ink px-5 font-semibold text-surface">
              Retry
            </button>
          </div>
        ) : !address ? (
          <p className="rounded-card border border-line bg-surface px-4 py-6 text-center text-sm text-muted">
            Setting up your wallet…
          </p>
        ) : (
          <>
            <TotalCard totals={portfolio.totals} history={portfolio.history} currency={currency} onCurrency={setCurrency} />
            <ActionRow onAddMoney={() => setAddOpen(true)} />
            {!loaded ? (
              <span className="block h-40 animate-pulse rounded-card bg-line" aria-hidden="true" />
            ) : portfolio.holdings!.length ? (
              <HoldingsList holdings={portfolio.holdings!} currency={currency} />
            ) : (
              <EmptyPortfolio onAddMoney={() => setAddOpen(true)} />
            )}
            <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
          </>
        )}
      </div>

      <aside className="hidden md:block">
        <div className="sticky top-10">
          {quickBuy && <BuyPanel asset={quickBuy} quote={quickBuy.quote} fairPrice={null} />}
        </div>
      </aside>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth/session";
import { AddMoneySheet } from "@/components/home/AddMoneySheet";
import { WithdrawSheet } from "@/components/withdraw/WithdrawSheet";

const BUTTON = "h-10 rounded-[10px] px-4 text-sm";

/**
 * Page header from Owo App.dc.html: eyebrow and title, then search, Withdraw and Add money.
 * Withdraw sends USDC to another Solana address. Search jumps to Explore, which has the search box.
 */
export function PageHeader({
  eyebrow,
  title,
  children,
  address: shown,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
  /** The wallet the page shows, when it isn't the session's (Home's dev-only ?viewAddress=). */
  address?: string | null;
}) {
  const session = useSession();
  const address = shown ?? session.address;
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {children ?? (eyebrow && <span className="text-[13px] text-muted">{eyebrow}</span>)}
        <h1 className="text-[26px] leading-[1.1] font-semibold tracking-[-0.035em] md:text-[32px]">{title}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pathname !== "/explore" && (
          <Link
            href="/explore"
            className="flex h-10 min-w-[220px] items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-3.5 text-sm text-subtle hover:border-[#C9CBC3]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span className="flex-1">Search stocks, ETFs, gold</span>
          </Link>
        )}
        {address && (
          <>
            <button type="button" onClick={() => setWithdrawOpen(true)} className={`${BUTTON} border border-line-strong bg-surface font-semibold text-ink hover:border-ink`}>
              Withdraw
            </button>
            <WithdrawSheet address={address} open={withdrawOpen} onClose={() => setWithdrawOpen(false)} readOnly={address !== session.address} />
            <button type="button" onClick={() => setAddOpen(true)} className={`${BUTTON} bg-brand font-semibold text-surface hover:bg-brand-hover`}>
              Add money
            </button>
            <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
          </>
        )}
      </div>
    </header>
  );
}

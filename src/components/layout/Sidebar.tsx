"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { initials, useSession } from "@/components/auth/session";
import { Logo } from "@/components/brand/Logo";
import { AddMoneySheet } from "@/components/home/AddMoneySheet";
import { CopyButton } from "@/components/ui/CopyButton";
import { getJson } from "@/lib/getJson";
import type { Balances } from "@/lib/portfolio/value";
import { shortAddress } from "@/lib/solana/address";
import { isActive } from "./isActive";
import { NavIcon, useNav } from "./nav";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** USDC in the wallet (1 USDC = $1), fetched once and again when the window regains focus. */
function useCash(address: string | null): number | null {
  const [cash, setCash] = useState<{ address: string; usdc: number } | null>(null);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const refresh = async () => {
      const res = await getJson<{ balances: Balances }>(`/api/wallet/${address}/balances`);
      if (!cancelled && res) setCash({ address, usdc: res.balances.usdc ?? 0 });
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, [address]);
  return cash && cash.address === address ? cash.usdc : null;
}

const ITEM = "relative flex min-h-10 items-center gap-[11px] rounded-[10px] px-2.5 text-sm";

export function Sidebar() {
  const pathname = usePathname();
  const nav = useNav();
  const { address, displayName, email } = useSession();
  const cash = useCash(address);
  const [addOpen, setAddOpen] = useState(false);
  return (
    <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-line bg-surface px-3.5 pt-[22px] pb-3.5 md:flex">
      <div className="flex items-center justify-between px-2">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="owó home">
          <Logo size={24} knockout="#FFFFFF" />
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-chip border border-line py-[3px] pr-2 pl-[7px] font-mono text-[10px] text-ink-2">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand shadow-[0_0_0_3px_rgba(14,107,69,.15)]" />
          Solana
        </span>
      </div>

      {address && (
        <div className="flex flex-col gap-2.5 rounded-[14px] bg-bg p-3.5">
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-muted">Cash to invest</span>
            <span className="text-[22px] font-semibold tracking-[-0.035em] tabular-nums">
              {cash === null ? <span className="block h-7 w-24 animate-pulse rounded-md bg-line" aria-label="Loading" /> : usd.format(cash)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex h-[34px] items-center justify-center gap-1.5 rounded-[9px] bg-ink text-[13px] font-semibold text-surface hover:bg-brand"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add money
          </button>
          <AddMoneySheet address={address} open={addOpen} onClose={() => setAddOpen(false)} />
        </div>
      )}

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <span className="px-2.5 pb-1.5 font-mono text-[10px] tracking-[0.08em] text-subtle uppercase">Menu</span>
        <ul className="flex flex-col gap-0.5">
          {nav.map(({ label, href, icon }) => {
            const active = href !== null && isActive(pathname, href);
            const body = (
              <>
                <span aria-hidden="true" className={`absolute top-2 bottom-2 -left-3.5 w-[3px] rounded-r-[3px] ${active ? "bg-brand" : ""}`} />
                <NavIcon name={icon} className={active ? "text-brand" : "text-subtle"} />
                <span className="flex-1">{label}</span>
              </>
            );
            return (
              <li key={label}>
                {href ? (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`${ITEM} font-medium text-ink-2 hover:bg-bg hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand-deep`}
                  >
                    {body}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${ITEM} font-medium text-subtle`}>
                    {body}
                    <span className="rounded-chip bg-bg px-2 py-0.5 text-[11px] text-muted">Soon</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-2">
        {address && (
          <div className="flex flex-col gap-2.5 rounded-[14px] bg-night p-3.5 text-surface">
            <span className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-night-muted">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7EE0AC" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" />
                </svg>
                Self-custody wallet
              </span>
              <a
                href={`https://solscan.io/account/${address}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-6 min-w-6 items-center justify-center text-night-muted hover:text-surface"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
                <span className="sr-only">View on Solana explorer (opens in a new tab)</span>
              </a>
            </span>
            <span className="flex items-center justify-between gap-2 rounded-[9px] border border-[#24342C] bg-[#16231D] py-1 pr-1 pl-2.5">
              <span className="font-mono text-xs">{shortAddress(address)}</span>
              <CopyButton
                text={address}
                what="wallet address"
                className="min-h-8 px-2 text-[11px] font-medium text-brand-bright hover:text-surface"
              />
            </span>
          </div>
        )}
        {address || email ? (
          <Link href="/profile" className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-bg">
            <span aria-hidden="true" className="flex size-[34px] flex-none items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">
              {initials(displayName)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[13px] font-semibold">{displayName ?? "Your account"}</span>
              {email && <span className="truncate text-[11px] text-subtle">{email}</span>}
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8A908B" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </Link>
        ) : (
          <Link href="/welcome" className="flex h-10 items-center justify-center rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Log in
          </Link>
        )}
      </div>
    </aside>
  );
}

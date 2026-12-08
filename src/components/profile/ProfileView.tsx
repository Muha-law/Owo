"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { CopyButton } from "@/components/ui/CopyButton";
import { useCurrency } from "@/components/home/useCurrency";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PageHeader } from "@/components/layout/PageHeader";
import { useFlags } from "@/components/layout/useFlags";
import { shortAddress } from "@/lib/solana/address";
import { AlertsPanel } from "@/components/alerts/Alerts";

/** Settings row from Owo App.dc.html: title and note on the left, the control on the right (stacked on phones). */
function Row({ title, note, children }: { title: string; note: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-x-6 gap-y-3 border-t border-line-soft px-4 py-5 first:border-t-0 md:grid-cols-2 md:px-[22px]">
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{note}</span>
      </span>
      <div>{children}</div>
    </div>
  );
}

export function ProfileView() {
  const session = useSession();
  const holding = useAuthRedirect();
  const flags = useFlags();
  const [exportFailed, setExportFailed] = useState(false);
  const [currency, setCurrency] = useCurrency();

  if (holding) {
    return (
      <AuthHold>
        <span className="block h-64 animate-pulse rounded-card bg-line" aria-busy="true" role="status" aria-label="Loading" />
      </AuthHold>
    );
  }

  const exportWallet = async () => {
    setExportFailed(false);
    try {
      await session.exportWallet();
    } catch {
      setExportFailed(true);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Wallet and account" title="Settings" />

      <section aria-label="Settings" className="max-w-[760px] overflow-hidden rounded-card border border-line bg-surface">
        <Row title="Wallet" note={session.embedded ? "Your owó wallet, provided by Privy. Only your login can sign for it: owó can't move or freeze it. Token issuers can freeze their tokens." : "A wallet you connected."}>
          {session.address ? (
            <span className="flex items-center justify-between gap-2.5 rounded-[10px] bg-bg py-1 pr-1 pl-3">
              <code className="font-mono text-[13px]" title={session.address}>
                {shortAddress(session.address)}
              </code>
              <span className="flex">
                <CopyButton text={session.address} what="wallet address" className="min-h-11 px-3 text-[13px] font-medium text-brand" />
                <a
                  href={`https://solscan.io/account/${session.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center px-3 text-[13px] font-medium text-brand"
                >
                  Solscan ↗<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            </span>
          ) : (
            <span className="text-sm text-muted">Setting up your wallet…</span>
          )}
        </Row>
        <Row title="Main currency" note="The other one shows alongside.">
          <div role="group" aria-label="Main currency" className="flex w-fit gap-0.5 rounded-[10px] bg-line-soft p-[3px]">
            {(["USD", "NGN"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={currency === c}
                onClick={() => setCurrency(c)}
                className="min-h-11 rounded-lg px-[18px] font-mono text-xs font-medium text-ink-2 aria-pressed:bg-ink aria-pressed:text-surface md:min-h-[34px]"
              >
                {c}
              </button>
            ))}
          </div>
        </Row>
        {session.embedded && (
          <Row
            title="Export wallet"
            note="See your private key to use this wallet in another app. Anyone with the key can take your money: never share it."
          >
            <button type="button" onClick={exportWallet} className="min-h-10 w-fit rounded-[10px] border border-line-strong px-4 text-sm font-medium hover:border-ink">
              Export wallet
            </button>
            {exportFailed && <p role="alert" className="mt-2 text-sm text-down">Export didn&apos;t open. Try again.</p>}
          </Row>
        )}
        <Row title="Alerts" note="Push notifications for a price, the naira rate or the Earn rate.">
          <AlertsPanel />
        </Row>
        {flags?.payday_enabled && (
          <Row title="Payday" note="Get paid in USDC with a payment link.">
            <Link href="/payday" className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong px-4 text-sm font-medium hover:border-ink">
              Open Payday
            </Link>
          </Row>
        )}
        <Row
          title="Privacy, terms and risks"
          note="What owó stores and why, the terms, and what can go wrong. Page visits are counted without cookies."
        >
          <span className="flex flex-wrap gap-x-5 text-sm font-medium text-brand">
            <LegalLinks />
          </span>
        </Row>
        <Row title="Account" note={[session.displayName, session.email ?? "No email linked"].filter(Boolean).join(" · ")}>
          <button
            type="button"
            onClick={() => void session.logout()}
            className="min-h-10 w-fit rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-medium text-down hover:border-down"
          >
            Log out
          </button>
        </Row>
      </section>
    </div>
  );
}

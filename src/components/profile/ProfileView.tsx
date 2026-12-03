"use client";

import { useState } from "react";
import { initials, useSession } from "@/components/auth/session";
import { AuthHold } from "@/components/auth/AuthHold";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { CopyButton } from "@/components/ui/CopyButton";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line px-4 py-4 first:border-t-0 md:px-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

export function ProfileView() {
  const session = useSession();
  const holding = useAuthRedirect();
  const [exportFailed, setExportFailed] = useState(false);

  if (holding) {
    return (
      <AuthHold>
        <span className="block h-64 animate-pulse rounded-card bg-line" aria-busy="true" aria-label="Loading" />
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
    <div className="mx-auto max-w-xl space-y-6">
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-chip bg-brand-soft font-display text-lg font-extrabold text-brand">
          {initials(session.displayName)}
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold">{session.displayName ?? "Profile"}</h1>
          {session.email && <p className="truncate text-sm text-muted">{session.email}</p>}
        </div>
      </header>

      <dl className="rounded-card border border-line bg-surface">
        <Row label="Email">{session.email ?? <span className="text-muted">Not linked</span>}</Row>
        <Row label="Solana wallet">
          {session.address ? (
            <>
              <code className="block font-mono text-sm break-all">{session.address}</code>
              <div className="mt-3 flex gap-2">
                <CopyButton text={session.address} what="wallet address" />
                <a
                  href={`https://solscan.io/account/${session.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center rounded-button border border-line bg-surface px-3 text-sm font-semibold"
                >
                  Solscan ↗<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
              <p className="mt-2 text-xs text-muted">
                {session.embedded ? "Your owó wallet. Only you control it." : "A wallet you connected."}
              </p>
            </>
          ) : (
            <span className="text-muted">Setting up your wallet…</span>
          )}
        </Row>
      </dl>

      {session.embedded && (
        <section className="rounded-card border border-line bg-surface px-4 py-4 md:px-5">
          <h2 className="font-semibold">Export wallet</h2>
          <p className="mt-1 text-sm text-muted">
            See your private key so you can use this wallet in another app. Anyone with the key can take your money: never share it.
          </p>
          <button type="button" onClick={exportWallet} className="mt-3 min-h-11 rounded-button border border-line-strong px-4 text-sm font-semibold">
            Export wallet
          </button>
          {exportFailed && <p role="alert" className="mt-2 text-sm text-down">Export didn&apos;t open. Try again.</p>}
        </section>
      )}

      <button
        type="button"
        onClick={() => void session.logout()}
        className="min-h-12 w-full rounded-button border border-line bg-surface font-semibold text-down"
      >
        Log out
      </button>
    </div>
  );
}

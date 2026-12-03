"use client";

import { AssetTile } from "@/components/asset/AssetTile";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { Logo } from "@/components/brand/Logo";
import { REGISTRY } from "@/lib/assets/registry";

// Collage of real registry assets (names and tiles only: no prices to go stale on a marketing screen).
const COLLAGE = [
  { id: "apple", className: "-rotate-6 translate-x-2" },
  { id: "nvidia", className: "rotate-3 -translate-x-1" },
  { id: "gold", className: "rotate-2 translate-x-3" },
  { id: "usdc", className: "-rotate-3 -translate-x-2" },
] as const;

const KIND = { stock: "US stock", etf: "ETF", commodity: "Gold ETF", cash: "Digital dollar" } as const;

export function WelcomeView() {
  const session = useSession();
  useAuthRedirect(); // logged-in users go Home
  const disabled = !session.configured || !session.ready;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <Logo size={30} knockout="#F5F6F2" />

      <div aria-hidden="true" className="my-8 grid grid-cols-2 gap-3">
        {COLLAGE.map(({ id, className }) => {
          const asset = REGISTRY.find((a) => a.id === id)!;
          return (
            <div key={id} className={`rounded-card border border-line bg-surface p-4 shadow-sm ${className}`}>
              <AssetTile tile={asset.tile} />
              <p className="mt-3 font-display font-bold">{asset.name}</p>
              <p className="text-xs text-muted">{KIND[asset.kind]}</p>
            </div>
          );
        })}
      </div>

      <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight">
        Own US stocks and dollars. Nobody can freeze them.
      </h1>
      <p className="mt-3 text-muted">
        Buy Apple, Nvidia, the S&amp;P 500, gold and digital dollars from Nigeria, starting with a few dollars. They sit in a
        wallet only you control.
      </p>

      <div className="mt-auto space-y-3 pt-8">
        <button
          type="button"
          onClick={session.loginWithEmail}
          disabled={disabled}
          className="min-h-12 w-full rounded-button bg-ink font-semibold text-surface disabled:opacity-60"
        >
          Continue with email
        </button>
        <button
          type="button"
          onClick={session.loginWithGoogle}
          disabled={disabled}
          className="min-h-12 w-full rounded-button border border-line-strong bg-surface font-semibold disabled:opacity-60"
        >
          Continue with Google
        </button>
        <button
          type="button"
          onClick={session.connectWallet}
          disabled={disabled}
          className="min-h-11 w-full text-sm font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-60"
        >
          I have a Solana wallet
        </button>
        {!session.configured && (
          <p role="status" className="text-center text-sm text-down">Login isn&apos;t set up yet.</p>
        )}
        <p className="pt-2 text-center text-xs text-muted">
          No seed phrase needed. Not available to US persons. Investing involves risk, including loss of value.
        </p>
      </div>
    </main>
  );
}

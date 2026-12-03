"use client";

import { AssetTile } from "@/components/asset/AssetTile";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { Logo } from "@/components/brand/Logo";
import { findAsset } from "@/lib/assets/registry";

// Collage from docs/design/Main.dc.html. Gold's caption differs from the mock ("by the gram"): our gold is
// GLDx, ETF shares, not grams.
const COLLAGE = [
  { id: "apple", caption: "from $1", className: "left-0 top-2 w-[214px] -rotate-3" },
  { id: "nvidia", caption: "fractional shares", className: "right-0 top-[70px] w-[200px] rotate-[2.5deg]" },
  { id: "gold", caption: "SPDR Gold ETF", className: "left-[22px] top-[140px] w-[190px] rotate-[1.5deg]" },
] as const;

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/**
 * Google's official multicolour "G" (developers.google.com/static/identity/images/g-logo.png, unmodified), at the
 * 20px size of Google's light button, 10px before the text. Never recoloured or redrawn (Google branding guidelines).
 */
function GoogleG() {
  // eslint-disable-next-line @next/next/no-img-element -- a fixed 20px brand asset: nothing for next/image to optimise
  return <img src="/brand/google-g.png" alt="" width={20} height={20} className="size-5 shrink-0" />;
}

const BUTTON = "flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-base font-semibold disabled:opacity-60";

export function WelcomeView() {
  const session = useSession();
  useAuthRedirect(); // logged-in users go Home
  const disabled = !session.configured || !session.ready;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[390px] flex-col px-6 pt-14 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Logo size={30} knockout="#F5F6F2" />

      <div aria-hidden="true" className="relative mt-7 h-[236px]">
        {COLLAGE.map(({ id, caption, className }) => {
          const asset = findAsset(id)!;
          return (
            <div
              key={id}
              className={`absolute flex items-center gap-3 rounded-[20px] border border-line bg-surface p-4 ${className}`}
            >
              <AssetTile asset={asset} size="row" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{asset.name}</span>
                <span className="text-[13px] text-muted">{caption}</span>
              </div>
            </div>
          );
        })}
        <div className="absolute top-[196px] right-3 flex -rotate-2 items-center gap-2 rounded-chip bg-brand px-4 py-2.5 text-sm font-semibold text-surface">
          <LockIcon />
          Your keys, your shares
        </div>
      </div>

      <h1 className="mt-7 font-display text-[31px] leading-[1.12] font-extrabold tracking-[-1px]">
        Own US stocks and dollars. Nobody can freeze them.
      </h1>
      <p className="mt-3.5 text-base leading-normal text-muted">
        Buy a slice of Apple, Nvidia or gold with as little as $1. It lives in your own wallet and trades every day of the
        week.
      </p>

      <div className="flex-1" />

      <div className="mt-8 flex flex-col gap-3">
        <button type="button" onClick={session.loginWithEmail} disabled={disabled} className={`${BUTTON} bg-ink text-surface`}>
          Continue with email
        </button>
        <button
          type="button"
          onClick={session.loginWithGoogle}
          disabled={disabled}
          // Google's light theme: white fill, 1px #747775 border, #1F1F1F text, G then 10px then text.
          className={`${BUTTON} border border-[#747775] bg-white px-3 text-[#1F1F1F]`}
        >
          <GoogleG />
          Continue with Google
        </button>
        {/* Not in the mock: the brief asks for existing wallets (Phantom, Solflare) too. Kept small. */}
        <button
          type="button"
          onClick={session.connectWallet}
          disabled={disabled}
          className="min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-60"
        >
          I already have a Solana wallet
        </button>
        {!session.configured && (
          <p role="status" className="text-center text-sm text-down">
            Login isn&apos;t set up yet.
          </p>
        )}
        <p className="mt-1.5 text-center text-xs leading-normal text-muted">
          No seed phrase needed. Not available to US persons.
          <br />
          Investing involves risk, including loss of value.
        </p>
      </div>
    </main>
  );
}

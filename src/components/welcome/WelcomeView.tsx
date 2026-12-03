"use client";

import { AssetTile } from "@/components/asset/AssetTile";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { Logo } from "@/components/brand/Logo";
import { REGISTRY, type Asset } from "@/lib/assets/registry";

// Two columns of the curated assets drifting in opposite directions (no prices: this page shows no live data).
// Each list is rendered four times (tall enough for big screens); moving up by one copy loops without a seam.
const LISTED = REGISTRY.filter((a) => a.kind !== "cash");
const COLUMNS = [LISTED.filter((_, i) => i % 2 === 0), LISTED.filter((_, i) => i % 2 === 1)];
const KIND = { stock: "Stock", etf: "Index fund", commodity: "Gold fund", cash: "Dollar" } as const;

function Card({ asset }: { asset: Asset }) {
  return (
    <div className="flex w-[230px] items-center gap-3 rounded-[14px] bg-surface py-3 pr-[18px] pl-3 shadow-[0_10px_30px_rgba(0,0,0,.25)]">
      <AssetTile asset={asset} size="lg" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">{asset.name}</span>
        <span className="text-[13px] text-muted">
          {asset.ticker} · {KIND[asset.kind]}
        </span>
      </span>
    </div>
  );
}

// Steps from the design. Step 1 differs: naira bank transfers aren't built yet, so it says how money gets in today.
const STEPS = [
  { title: "Add dollars", body: "Send USDC on Solana to your wallet. Paying with naira is coming soon." },
  { title: "Buy from $1", body: "Stocks are tokenized by xStocks and backed 1:1 by real shares." },
  { title: "Hold it yourself", body: "Everything sits in your own Solana wallet. Sell any day, or move it to another wallet." },
];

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

const BUTTON = "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-button text-[15px] font-semibold tracking-[-0.01em] disabled:opacity-60";

export function WelcomeView() {
  const session = useSession();
  useAuthRedirect(); // logged-in users go Home
  const disabled = !session.configured || !session.ready;

  return (
    <main className="grid min-h-dvh grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] bg-bg">
      <div className="flex flex-col justify-between gap-12 px-6 pt-9 pb-[calc(2.25rem+env(safe-area-inset-bottom))] md:px-[clamp(24px,5vw,80px)]">
        <Logo size={26} knockout="#F4F4EF" />

        <div className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-6 text-center">
          <span className="font-mono text-xs tracking-[0.06em] text-brand uppercase">Your keys, your shares</span>
          <h1 className="text-[44px] leading-[0.98] font-semibold tracking-[-0.045em] text-balance lg:text-[clamp(44px,5.6vw,72px)]">
            Own US stocks and dollars. Nobody can freeze them.
          </h1>
          <p className="max-w-[440px] text-lg leading-[1.55] text-pretty text-ink-2">
            Buy a slice of Apple, Nvidia or gold with as little as $1. It lives in your own wallet and trades every day of
            the week.
          </p>
          <div className="flex w-full max-w-[380px] flex-col items-center gap-2.5 pt-2">
            <button type="button" onClick={session.loginWithEmail} disabled={disabled} className={`${BUTTON} bg-ink text-surface hover:bg-brand`}>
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
            {/* Not in the design: the brief asks for existing wallets (Phantom, Solflare) too. Kept small. */}
            <button
              type="button"
              onClick={session.connectWallet}
              disabled={disabled}
              className="min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-60"
            >
              I already have a Solana wallet
            </button>
            {!session.configured && (
              <p role="status" className="text-sm text-down">
                Login isn&apos;t set up yet.
              </p>
            )}
            <p className="text-[13px] text-muted">No seed phrase needed. Not available to US persons.</p>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
          <ol className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-5 border-t border-line-strong pt-5">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] text-brand">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-[15px] font-semibold tracking-[-0.015em]">{step.title}</span>
                <span className="text-[13px] leading-normal text-pretty text-muted">{step.body}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-subtle">Investing involves risk, including loss of value.</p>
        </div>
      </div>

      <div aria-hidden="true" className="flex p-4">
        <div className="relative flex min-h-[420px] flex-1 flex-col justify-end overflow-hidden rounded-[24px] bg-night p-6 md:min-h-[520px] md:p-[clamp(24px,4vw,48px)]">
          <div aria-hidden="true" className="absolute -top-24 -right-24 size-[420px] rounded-full bg-brand/40 blur-[110px] motion-safe:animate-[owo-glow_9s_ease-in-out_infinite]" />
          <div className="absolute inset-0 flex justify-center gap-5 overflow-hidden [mask-image:linear-gradient(transparent,black_15%,black_68%,transparent_88%)]">
            {COLUMNS.map((column, c) => (
              <div
                key={c}
                className={`flex-col gap-[18px] ${c ? "mt-24 hidden sm:flex motion-safe:animate-[owo-scroll_38s_linear_infinite_reverse]" : "flex motion-safe:animate-[owo-scroll_32s_linear_infinite]"}`}
              >
                {[...column, ...column, ...column, ...column].map((asset, i) => (
                  <Card key={`${asset.id}-${i}`} asset={asset} />
                ))}
              </div>
            ))}
          </div>
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 font-mono text-xs text-night-muted">
            <span>Settles on Solana · 24/7</span>
            <span className="inline-flex items-center gap-2 rounded-chip bg-brand px-3.5 py-2 font-sans text-[13px] font-semibold text-surface">
              <LockIcon />
              Your keys, your shares
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { Logo } from "@/components/brand/Logo";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { useFlags } from "@/components/layout/useFlags";
import { Showcase, Tape, useLivePrices } from "./Showcase";

// design_handoff_welcome/Owo Welcome.dc.html. Motion is Web Animations started on mount; with reduced motion the
// splash is hidden by CSS and nothing animates.

const STEPS = [
  { title: "Add dollars.", body: "Send USDC on Solana to your owó wallet. We show you how, and what it's worth in naira." },
  { title: "Pick what to own.", body: "Tokens that track US stocks, ETFs and gold. Before you buy, owó compares your price with other issuers." },
  { title: "Hold it yourself.", body: "Your tokens stay in your own wallet. Sell or withdraw without asking us." },
];
const WHY = [
  { title: "Priced in naira.", body: "See your holdings in naira and dollars, with live prices from CoinGecko." },
  { title: "Check the price first.", body: "Compare your price with other issuers before you buy, so you can spot a bad one." },
  { title: "Your wallet, not ours.", body: "A wallet only you control. Sign in with email or Google, no seed phrase to manage." },
];
const PAY_LINK = "Get paid by link"; // shown only while Payday is on
const ALSO = ["Earn on idle dollars", "Price alerts", "Weekly recap", PAY_LINK, "Withdraw"];
const HEADLINE = ["Invest in US stocks.", "See it all in naira."];
const LINE = "M26 82 L50 60 L64 72 L100 34 M84 32 L102 32 L102 50"; // the logo's arrow (Logo.tsx)
const EASE = "cubic-bezier(.2,.8,.2,1)";

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

/** Mint glow behind the headline (16s) and a faint gold one bottom-right (21s). */
function LeftGlow() {
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const x = a.current?.animate(
      [{ transform: "translate(0,0) scale(1)" }, { transform: "translate(6%, 4%) scale(1.12)" }, { transform: "translate(-4%, 6%) scale(.96)" }, { transform: "translate(0,0) scale(1)" }],
      { duration: 16000, iterations: Infinity, easing: "ease-in-out" },
    );
    const y = b.current?.animate([{ transform: "translate(0,0)" }, { transform: "translate(-8%, -6%)" }, { transform: "translate(0,0)" }], {
      duration: 21000,
      iterations: Infinity,
      easing: "ease-in-out",
    });
    return () => {
      x?.cancel();
      y?.cancel();
    };
  }, []);
  const base = "pointer-events-none absolute -z-10 aspect-square rounded-full blur-[20px] will-change-transform";
  return (
    <>
      <div ref={a} className={`${base} top-[8%] left-[18%] w-[64%]`} style={{ background: "radial-gradient(circle, rgba(126,224,172,.32), rgba(126,224,172,0) 62%)" }} />
      <div ref={b} className={`${base} -right-[12%] -bottom-[14%] w-[46%]`} style={{ background: "radial-gradient(circle, rgba(201,162,39,.14), rgba(201,162,39,0) 65%)" }} />
    </>
  );
}

/** The intro: splash, panel, headline words, underline, the rest; then the button shimmer and the step loop. */
function useIntro(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    // Hydrated late (slow phone, or a client-side visit): the content is already showing, so don't replay it.
    const lag = performance.now();
    if (!el || lag > 1000 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const q = (s: string) => [...el.querySelectorAll<HTMLElement | SVGElement>(s)];
    const anims: Animation[] = [];
    const go = (n: Element, k: Keyframe[], o: KeyframeAnimationOptions) => anims.push(n.animate(k, o));
    const T = 1500 - lag; // the CSS splash leaves at 1.25-1.75s after page start
    q("[data-panel]").forEach((p) => go(p, [{ opacity: 0, transform: "translateX(40px)" }, { opacity: 1, transform: "none" }], { duration: 900, delay: T, easing: EASE, fill: "backwards" }));
    const rise = q("[data-rise]");
    rise.slice(0, 2).forEach((n, i) => go(n, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: T + i * 100, easing: EASE, fill: "backwards" }));
    const words = q("[data-word]");
    words.forEach((w, i) => go(w, [{ transform: "translateY(110%) rotate(4deg)" }, { transform: "none" }], { duration: 850, delay: T + 220 + i * 70, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
    const W = T + 220 + words.length * 70 + 450;
    q("[data-underline]").forEach((u) => go(u, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 600, delay: W, easing: "cubic-bezier(.7,0,.2,1)", fill: "both" }));
    rise.slice(2).forEach((n, i) => go(n, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: W - 200 + i * 120, easing: EASE, fill: "backwards" }));
    q("[data-shimmer]").forEach((s) =>
      go(s, [{ transform: "translateX(-120%)" }, { transform: "translateX(260%)", offset: 0.3 }, { transform: "translateX(260%)" }], {
        duration: 4200,
        delay: W + 600,
        iterations: Infinity,
        easing: "cubic-bezier(.4,0,.2,1)",
      }),
    );

    // Steps: a green fill runs across the active step and its title turns green, then the next; loops after step 3.
    const fills = q("[data-step-fill]");
    const titles = q("[data-step-title]");
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      if (i === 0) fills.forEach((f) => f.getAnimations().forEach((a) => a.cancel()));
      titles.forEach((t, j) => t.classList.toggle("text-brand", j === i));
      fills[i].animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 2600, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
      timer = setTimeout(() => {
        i = (i + 1) % fills.length;
        run();
      }, i === fills.length - 1 ? 3600 : 2900);
    };
    if (fills.length) timer = setTimeout(run, W + 200);

    return () => {
      clearTimeout(timer);
      anims.forEach((a) => a.cancel());
      fills.forEach((f) => f.getAnimations().forEach((a) => a.cancel()));
    };
  }, [root]);
}

/** Steps, Why owó, Also in owó and the closing call: inline on desktop, in the "How owó works" sheet on phones. */
function More({ sheet, payday, onGetStarted }: { sheet: boolean; payday: boolean; onGetStarted: () => void }) {
  const why = sheet ? "why-sheet" : "why";
  return (
    <>
      {/* Only the inline copy carries the data-* hooks the intro animation looks for. */}
      <ol data-rise={sheet ? undefined : ""} className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-5">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex flex-col gap-1.5">
            <span aria-hidden="true" className="relative mb-3 block h-0.5 overflow-hidden rounded-[2px] bg-line-strong">
              {!sheet && <span data-step-fill="" className="absolute inset-0 origin-left bg-brand [transform:scaleX(0)]" />}
            </span>
            <span className="font-mono text-[11px] text-brand">{String(i + 1).padStart(2, "0")}</span>
            <span data-step-title={sheet ? undefined : ""} className="text-[15px] font-semibold tracking-[-0.015em] transition-colors duration-300">
              {step.title}
            </span>
            <span className="text-[13px] leading-normal text-pretty text-muted">{step.body}</span>
          </li>
        ))}
      </ol>

      <section aria-labelledby={why} className="flex flex-col gap-6">
        <h2 id={why} className="font-mono text-xs tracking-[0.08em] text-brand">
          Why owó
        </h2>
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8">
          {WHY.map((card) => (
            <li key={card.title} className="flex flex-col gap-1.5 last:odd:col-span-2">
              <span aria-hidden="true" className="mb-3 block h-0.5 rounded-[2px] bg-line-strong" />
              <span className="text-[15px] font-semibold tracking-[-0.015em]">{card.title}</span>
              <span className="text-[13px] leading-normal text-pretty text-muted">{card.body}</span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-normal text-pretty text-muted">
          <span className="font-semibold text-ink-2">Also in owó:</span> {ALSO.filter((x) => x !== PAY_LINK || payday).join(" · ")}
        </p>
      </section>

      <section className={`flex flex-col items-center gap-5 text-center ${sheet ? "" : "py-8"}`}>
        <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.035em] text-balance">Start small. Hold it yourself.</h2>
        <button type="button" onClick={onGetStarted} className={`${BUTTON} max-w-[380px] bg-ink text-surface hover:bg-brand`}>
          Get started
        </button>
        <p className="text-[13px] text-muted">Built on Solana · Swaps by Jupiter</p>
      </section>
    </>
  );
}

const BUTTON = "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-button text-[15px] font-semibold tracking-[-0.01em] transition-[background-color,border-color,transform] active:scale-[.99] disabled:opacity-60";

export function WelcomeView() {
  const session = useSession();
  useAuthRedirect(); // logged-in users go Home
  const disabled = !session.configured || !session.ready;
  const root = useRef<HTMLElement>(null);
  useIntro(root);
  const login = useRef<HTMLButtonElement>(null);
  const goToLogin = () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    login.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
    login.current?.focus({ preventScroll: true });
  };
  const { live, flash } = useLivePrices();
  const flags = useFlags();
  const [more, setMore] = useState(false);

  return (
    <main ref={root} className="grid min-h-dvh grid-cols-[repeat(auto-fit,minmax(min(100%,480px),1fr))] bg-bg">
      {/* Splash: our logo draws itself, then lifts away. All CSS; hidden for reduced motion. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 flex animate-[owo-splash-out_500ms_cubic-bezier(.7,0,.3,1)_1250ms_forwards] items-center justify-center bg-bg motion-reduce:hidden"
      >
        <div className="flex items-center gap-3.5">
          <svg viewBox="0 0 120 120" width="56" height="56" fill="none">
            <circle className="animate-[owo-draw_700ms_cubic-bezier(.6,0,.2,1)_100ms_forwards]" cx="60" cy="60" r="38" stroke="#121714" strokeWidth="14" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
            <path className="animate-[owo-draw_700ms_cubic-bezier(.6,0,.2,1)_320ms_forwards]" d={LINE} stroke="#0E6B45" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
          </svg>
          <span className="animate-[owo-fade-in_500ms_cubic-bezier(.2,.8,.2,1)_520ms_forwards] text-[44px] font-bold tracking-[-0.04em] opacity-0">
            owó
          </span>
        </div>
      </div>

      <div className="relative isolate flex flex-col gap-16 overflow-hidden px-[clamp(24px,5vw,72px)] pt-8 short:pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            backgroundImage: "linear-gradient(rgba(18,23,20,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(18,23,20,.055) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            backgroundPosition: "center center",
            maskImage: "radial-gradient(ellipse 75% 55% at 50% 38%, #000 0%, transparent 78%)",
          }}
        />
        <LeftGlow />
        {/* Sized to content, so the steps follow the hero directly; on phones it fits one screen (checked at 360x640). */}
        <div className="flex flex-col gap-6 short:gap-3 md:gap-10">
          <div data-rise="" className="flex items-center justify-between gap-6">
            <Logo size={26} knockout="#F4F4EF" />
            <Tape live={live} />
          </div>

          <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-4 text-center short:gap-2.5 md:gap-[22px]">
            <span data-rise="" className="font-mono text-xs tracking-[0.08em] text-brand uppercase">
              Your wallet, your tokens
            </span>
            {/* 42px: the largest size that keeps each sentence on one line in the 560px column. */}
            <h1 aria-label={HEADLINE.join(" ")} className="text-[34px] leading-[1.08] font-semibold tracking-[-0.045em] short:text-[30px] md:text-[42px]">
              {HEADLINE.map((line, i) => (
                <span key={line} aria-hidden="true" className={`flex flex-wrap justify-center gap-x-[0.24em] ${i ? "font-bold text-brand" : ""}`}>
                  {line.split(" ").map((w) => (
                    <span key={w} className="relative inline-block overflow-hidden pb-[0.08em]">
                      <span data-word="" className="inline-block">
                        {w}
                      </span>
                      {w === "naira." && <span data-underline="" className="absolute inset-x-0 bottom-[0.06em] h-[0.07em] origin-left rounded-[1px] bg-brand" />}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p data-rise="" className="max-w-[440px] text-base leading-[1.5] text-pretty text-ink-2 short:text-[15px] short:leading-[1.4] md:text-lg md:leading-[1.55]">
              Buy tokens that track Apple, Nvidia, the S&amp;P 500 and gold, from about $1, using USDC. Your holdings show in naira, and everything sits in
              your own Solana wallet.
            </p>
            <div data-rise="" className="flex w-full max-w-[380px] flex-col items-stretch gap-2.5 pt-2.5 short:gap-2 short:pt-1">
              <button
                ref={login}
                type="button"
                onClick={session.loginWithEmail}
                disabled={disabled}
                className={`${BUTTON} short:h-11 relative overflow-hidden bg-ink text-surface hover:bg-brand`}
              >
                <span className="relative">Continue with email</span>
                <span data-shimmer="" aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-2/5 [transform:translateX(-120%)] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,.22),transparent)]" />
              </button>
              <button
                type="button"
                onClick={session.loginWithGoogle}
                disabled={disabled}
                // Google's light theme: white fill, 1px #747775 border, #1F1F1F text, G then 10px then text.
                className={`${BUTTON} short:h-11 border border-[#747775] bg-white px-3 text-[#1F1F1F] hover:border-ink`}
              >
                <GoogleG />
                Continue with Google
              </button>
              {/* One row on phones, to keep the first screen short. */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 short:gap-x-3">
                <button
                  type="button"
                  onClick={session.connectWallet}
                  disabled={disabled}
                  className="min-h-11 text-sm font-semibold text-brand short:text-[13px] underline-offset-[3px] hover:underline disabled:opacity-60"
                >
                  I already have a Solana wallet
                </button>
                <button type="button" onClick={() => setMore(true)} className="min-h-11 text-sm font-medium text-ink-2 underline underline-offset-[3px] short:text-[13px] md:hidden">
                  How owó works
                </button>
              </div>
              {!session.configured && (
                <p role="status" className="text-sm text-down">
                  Login isn&apos;t set up yet.
                </p>
              )}
              <p className="text-[13px] text-muted">No seed phrase needed. Not available to US persons. Investing involves risk. Network fees apply.</p>
            </div>
          </div>

        </div>

        {/* Phones get this in the "How owó works" sheet, so the first screen is only the hero. */}
        <div className="flex flex-col gap-16 max-md:hidden">
          <More sheet={false} payday={!!flags?.payday_enabled} onGetStarted={goToLogin} />
        </div>
        <Sheet title="How owó works" open={more} onClose={() => setMore(false)}>
          <div className="mt-5 flex flex-col gap-10">
            <More
              sheet
              payday={!!flags?.payday_enabled}
              onGetStarted={() => {
                setMore(false);
                setTimeout(goToLogin, 0); // after the dialog has closed and given focus back
              }}
            />
          </div>
        </Sheet>
        <PriceAttribution />
      </div>

      <div data-panel="" aria-hidden="true" className="sticky top-0 flex h-dvh min-h-[584px] self-start p-3">
        <div
          className="relative min-h-[560px] flex-1 overflow-hidden rounded-[24px]"
          style={{
            background:
              "radial-gradient(110% 75% at 0% 0%, #17583A 0%, rgba(23,88,58,0) 60%), radial-gradient(90% 70% at 100% 100%, #1C3266 0%, rgba(28,50,102,0) 62%), radial-gradient(60% 50% at 85% 10%, rgba(126,224,172,.18) 0%, rgba(126,224,172,0) 70%), #0B1410",
          }}
        >
          <Showcase live={live} flash={flash} />
          <div className="absolute inset-x-0 bottom-0 z-[3] flex items-center justify-between gap-4 bg-[linear-gradient(to_top,rgba(11,20,16,.92)_40%,transparent)] px-[clamp(20px,3vw,40px)] pt-14 pb-7">
            <span className="inline-flex items-center gap-2 font-mono text-xs text-night-muted">
              <span className="size-1.5 rounded-full bg-brand-bright shadow-[0_0_0_3px_rgba(126,224,172,.18)]" />
              Settles on Solana · 24/7
            </span>
            <span className="inline-flex flex-none items-center gap-2 rounded-chip bg-brand px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap text-surface">
              <LockIcon />
              Your wallet, your tokens
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

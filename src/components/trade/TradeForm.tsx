"use client";

import Link from "next/link";
import { useState } from "react";
import type { Asset } from "@/lib/assets/registry";
import { formatNgn, formatUsd } from "@/lib/format";
import { formatSol, networkFeeLamports, type SolCost } from "@/lib/trade/amounts";
import { BUY_PRESETS_USD, LAMPORTS_PER_SOL, PLATFORM_FEE_BPS, SELL_PERCENTS, SLIPPAGE_OPTIONS_BPS } from "@/lib/trade/config";
import { TRADE_ERROR_COPY } from "@/lib/trade/errors";
import { impactTone, type TradeQuote, type TradeSide } from "@/lib/trade/quote";
import { useSession } from "@/components/auth/session";
import { useRiskConsent } from "@/components/legal/useRiskConsent";
import { useMarketOpen } from "@/components/market/useMarketOpen";
import { Sheet } from "@/components/ui/Sheet";
import { useTrade, type Trade } from "./useTrade";
import { Explain } from "@/components/ui/Explain";

const sharesFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
// Small trades: 4 significant digits, so "You get" and "At least" differ visibly (0.003418 vs 0.003401).
const smallSharesFmt = new Intl.NumberFormat("en-US", { minimumSignificantDigits: 4, maximumSignificantDigits: 4 });
const smallUsdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const SMALL_TRADE_USD = 10;
const shares = (n: number, small = false) => `${(small && n < 1 ? smallSharesFmt : sharesFmt).format(n)} ${n === 1 ? "share" : "shares"}`;
/** Dollars for You get / At least: 4 decimals under $10 so the slippage floor shows. */
const usdPrecise = (n: number, small: boolean) => (small ? smallUsdFmt.format(n) : formatUsd(n));
const pct = (n: number) => `${n.toFixed(2)}%`;
const IMPACT_INK = { good: "text-brand", warn: "text-warn-ink", bad: "text-down" } as const;
const PRICE_INK = { muted: "text-muted", warn: "text-warn-ink", bad: "text-down" } as const;

/** Neutral price line with an explanation (native <details>: works with touch, keyboard and screen readers). */
function MarketLine({ text, tone }: { text: string; tone: keyof typeof PRICE_INK }) {
  return (
    <details className="group text-sm">
      <summary className={`flex cursor-pointer list-none items-center gap-1.5 font-medium ${PRICE_INK[tone]}`}>
        {text}
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8v.01" />
        </svg>
        <span className="sr-only">What does this mean?</span>
      </summary>
      <p className="mt-1.5 rounded-button bg-bg px-3 py-2 text-xs text-muted">
        Compared with the average price of the same stock from other issuers. A trade price always includes Jupiter&apos;s
        0.1% fee and a little price impact, so being slightly above (when buying) or below (when selling) is normal. The
        fair price check on the asset page is the official verdict.
      </p>
    </details>
  );
}

export function feeLine(cost: SolCost, solUsd: number | null, estimated: boolean) {
  const lamports = networkFeeLamports(cost);
  const dollars = solUsd === null ? null : (lamports / LAMPORTS_PER_SOL) * solUsd;
  const usd = dollars === null ? "" : ` (${dollars > 0 && dollars < 0.01 ? "< $0.01" : formatUsd(dollars)})`;
  return `${estimated ? "≈ " : ""}${formatSol(lamports)} SOL${usd}`;
}


export function Row({ label, children, ink = "" }: { label: React.ReactNode; children: React.ReactNode; ink?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line-soft py-[11px] text-sm last:border-b-0">
      <dt className="text-muted">{label}</dt>
      <dd className={`text-right font-semibold tabular-nums ${ink}`}>{children}</dd>
    </div>
  );
}

function RepeatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 4v5h-5" />
    </svg>
  );
}

/**
 * Buy or sell form (Buy.dc.html). `page` is the mobile /buy and /sell screen; `panel` is the desktop right column.
 * Both run the same useTrade hook.
 */
export function TradeForm({
  asset,
  side,
  variant,
  address,
  readOnly = false,
}: {
  asset: Asset;
  side: TradeSide;
  variant: "page" | "panel";
  address: string | null;
  readOnly?: boolean;
}) {
  const t = useTrade(asset, side, address, readOnly);
  const session = useSession();
  const marketOpen = useMarketOpen();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const consent = useRiskConsent(side === "buy" && !readOnly);
  const buy = side === "buy";
  const page = variant === "page";
  const loggedIn = session.authenticated || readOnly;
  const q = t.quote;
  const verb = buy ? "Buy" : "Sell";

  // Sell: what you typed, or the chip's dollar value (selected on focus, so typing replaces it).
  const sellValue = t.sellUsd !== null ? t.sellUsd :Number.isFinite(t.estimateUsd) && t.estimateUsd > 0 ? (q?.usd ?? t.estimateUsd).toFixed(2) : "";
  const amountValue = buy ? t.amount : sellValue;
  const soldShares = buy ? null : (q?.shares ?? t.sellShares);
  const ngnUsd = buy ? Number(t.amount) : (q?.usd ?? t.estimateUsd);
  const blocking = loggedIn ? (t.problem ?? t.solProblem) : null;
  const canReview = loggedIn && !t.empty && !blocking && !!q && t.stage === "edit" && consent.ok;
  const cta = !loggedIn
    ? `Log in to ${buy ? "buy" : "sell"}`
    : t.empty
      ? buy || t.custom
        ? "Enter an amount"
        : `You don't own any ${asset.name}`
    : t.stage === "building"
      ? "Getting your order…"
      : t.armed
        ? "Tap again to confirm"
        : t.priceOff
          ? `${verb} anyway`
          : buy
            ? `Buy ${t.amount ? `$${t.amount}` : ""} of ${asset.name}`
            : t.sellAll
              ? `Sell all ${asset.name}`
              : t.custom
                ? `Sell $${t.sellUsd} of ${asset.name}`
                : `Sell ${t.percent}% of ${asset.name}`;

  return (
    <div className={page ? "flex flex-col gap-[18px]" : "flex flex-col gap-4"}>
      {/* Amount */}
      <div className={`flex flex-col items-center gap-1.5 ${page ? "pt-[18px] pb-1.5" : ""}`}>
        <label className="flex items-baseline justify-center rounded-xl px-3 font-display font-semibold tracking-[-2px] focus-within:outline-2 focus-within:outline-brand">
          <span className={page ? "text-[56px]" : "text-[40px]"} aria-hidden="true">
            $
          </span>
          <input
            inputMode="decimal"
            aria-label={buy ? "Amount in dollars" : "Amount to sell in dollars"}
            value={amountValue}
            placeholder="0"
            onFocus={(e) => !buy && e.target.select()}
            onChange={(e) => (buy ? t.setAmount(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1")) : t.setSellUsd(e.target.value))}
            style={{ width: `${Math.max(amountValue.length, 1)}ch` }}
            className={`bg-transparent outline-none tabular-nums placeholder:text-subtle ${page ? "text-[56px]" : "text-[40px]"}`}
          />
        </label>
        {!buy && soldShares !== null && soldShares > 0 && (
          <span aria-live="polite" className="text-sm font-medium text-ink-2 tabular-nums">
            ≈ {shares(soldShares)}
            {t.sellAll && " · all you have"}
          </span>
        )}
        <span className="text-sm text-muted">
          {t.ngnPerUsd && Number.isFinite(ngnUsd) && ngnUsd > 0 ? `≈ ${formatNgn(ngnUsd * t.ngnPerUsd)} at today’s rate` : " "}
        </span>
        {loggedIn && (
          <span className="mt-1.5 rounded-chip border border-line bg-surface px-3 py-1.5 text-xs text-muted">
            {t.wallet === null ? (
              "Checking your balance…"
            ) : buy ? (
              <>
                Available: <strong className="font-semibold text-ink">{formatUsd(t.availableUsd)}</strong> in dollars
              </>
            ) : (
              <>
                You have <strong className="font-semibold text-ink">{shares(t.heldShares)}</strong>
                {t.availableUsd !== null && <> · {formatUsd(t.availableUsd)}</>}
              </>
            )}
          </span>
        )}
      </div>

      {/* Presets */}
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={buy ? "Preset amounts" : "How much to sell"}>
        {buy
          ? BUY_PRESETS_USD.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={Number(t.amount) === p}
                onClick={() => t.setAmount(String(p))}
                className="h-11 rounded-xl border border-line bg-surface text-[15px] font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
              >
                ${p}
              </button>
            ))
          : SELL_PERCENTS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={!t.custom && t.percent === p}
                onClick={() => t.setPercent(p)}
                className="h-11 rounded-xl border border-line bg-surface text-[15px] font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
              >
                {p === 100 ? "Sell all" : `${p}%`}
              </button>
            ))}
      </div>

      {blocking && (
        <p role="alert" className="rounded-button bg-down-soft px-4 py-3 text-sm text-down">
          {blocking}
        </p>
      )}

      {/* Quote */}
      <dl className="flex flex-col rounded-[20px] border border-line bg-surface px-4 py-1.5" aria-busy={!q && !t.problem}>
        <Row label={buy ? "You get" : "You sell"}>{q ? shares(q.shares, q.usd < SMALL_TRADE_USD) : "–"}</Row>
        <Row label="Price per share">
          {q ? formatUsd(q.pricePerShare) : "–"}
          {q && t.ngnPerUsd != null && <span className="block text-xs font-normal text-muted">≈ {formatNgn(q.pricePerShare * t.ngnPerUsd)}</span>}
        </Row>
        <Row label={<>Price impact<Explain topic="impact" /></>} ink={q ? IMPACT_INK[impactTone(q.impactPct)] : ""}>
          {q ? pct(q.impactPct) : "–"}
        </Row>
        <Row
          label={
            <>
              <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex min-h-6 items-center gap-1 text-muted underline decoration-dotted underline-offset-4">
                Max slippage
              </button>
              <Explain topic="slippage" />
            </>
          }
        >
          {(t.slippageBps / 100).toFixed(1)}%
        </Row>
        {loggedIn && (
          <Row label="Network fee">
            <span className="flex flex-col items-end">
              {feeLine(t.solCost, q?.solUsd ?? null, !q?.built)}
              {t.solCost.rentLamports > 0 && <span className="text-xs font-normal text-muted">incl. one-time account setup</span>}
            </span>
          </Row>
        )}
        <Row label="owó fee">
          <span className="flex flex-col items-end">
            {PLATFORM_FEE_BPS === 0 ? "Free during beta" : pct(PLATFORM_FEE_BPS / 100)}
            {q && <span className="text-xs font-normal text-muted">Jupiter&apos;s {pct(q.feeBps / 100)} is in the price</span>}
          </span>
        </Row>
      </dl>
      {t.quoteState === "busy" && <p className="-mt-2 text-xs text-muted">Quotes are busy. Retrying…</p>}
      {t.quoteState === "failed" && !q && <p className="-mt-2 text-xs text-down">We couldn&apos;t get a quote. Retrying…</p>}

      {buy && (
        <div className="flex items-center gap-3 rounded-button border border-line bg-surface px-3 py-2.5 opacity-70" aria-disabled="true">
          <span className="text-brand">
            <RepeatIcon />
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">
              Repeat every Friday <span className="ml-1 text-xs font-medium text-muted">Soon</span>
            </span>
            <span className="text-xs text-muted">Build your position automatically</span>
          </span>
          <span role="switch" aria-checked="false" aria-disabled="true" aria-label="Repeat every Friday (coming soon)" className="flex h-[26px] w-11 items-center rounded-chip bg-line-strong p-[3px]">
            <span className="size-5 rounded-full bg-surface" />
          </span>
        </div>
      )}

      {/* Fair price, right above the button */}
      {t.vsMarket && <MarketLine text={t.vsMarket.text} tone={t.vsMarket.tone} />}
      {marketOpen === false && (
        <p className="text-xs text-muted">US market closed. Trading stays open on Solana; prices may drift until it reopens.</p>
      )}

      <div className="flex flex-col gap-2.5">
        {consent.box}
        {loggedIn ? (
          <button
            type="button"
            disabled={!canReview}
            onClick={() => void t.review()}
            className={`h-12 rounded-button text-[15px] font-semibold tracking-[-0.01em] text-surface disabled:cursor-not-allowed disabled:opacity-50 ${t.priceOff ? "bg-down" : "bg-ink"}`}
          >
            {cta}
          </button>
        ) : (
          <Link href="/welcome" className="flex h-12 items-center justify-center rounded-button bg-ink text-[15px] font-semibold text-surface">
            {cta}
          </Link>
        )}
        <span className="text-center text-[11px] text-muted">Routed through Jupiter on Solana</span>
      </div>

      <SlippageSheet t={t} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ConfirmSheet t={t} asset={asset} side={side} readOnly={readOnly} external={!session.embedded && !readOnly} connecting={!readOnly && !session.canSign} />
      <ResultSheet t={t} asset={asset} side={side} />
    </div>
  );
}

function SlippageSheet({ t, open, onClose }: { t: Trade; open: boolean; onClose: () => void }) {
  return (
    <Sheet title="Max slippage" open={open} onClose={onClose}>
      <p className="mt-1 text-sm text-muted">
        If the price moves more than this before your trade lands, it&apos;s cancelled instead of filling at a worse price.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Max slippage">
        {SLIPPAGE_OPTIONS_BPS.map((bps) => (
          <button
            key={bps}
            type="button"
            role="radio"
            aria-checked={t.slippageBps === bps}
            onClick={() => {
              t.setSlippageBps(bps);
              onClose();
            }}
            className="h-12 rounded-xl border border-line font-semibold aria-checked:border-ink aria-checked:bg-ink aria-checked:text-surface"
          >
            {(bps / 100).toFixed(1)}%
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function ConfirmSheet({
  t,
  asset,
  side,
  readOnly,
  external,
  connecting,
}: {
  t: Trade;
  asset: Asset;
  side: TradeSide;
  readOnly: boolean;
  external: boolean;
  /** Logged in, but the wallet isn't connected yet (Privy lists it a moment after login). */
  connecting: boolean;
}) {
  // Stays open while a stale order is rebuilt ("building" with an order).
  const open = ["confirm", "signing", "sending", "building"].includes(t.stage) && !!t.order;
  const q: TradeQuote | null = t.order?.quote ?? null;
  const small = !!q && q.usd < SMALL_TRADE_USD;
  const buy = side === "buy";
  const busy = t.stage === "signing" || t.stage === "sending" || t.stage === "building";
  const button = readOnly
    ? "Read-only view: can't sign"
    : t.stage === "building"
      ? "Updating the price…"
      : t.stage === "signing"
      ? external
        ? "Approve in your wallet…"
        : "Signing…"
      : t.stage === "sending"
        ? "Sending to Solana…"
        : connecting
          ? "Connecting your wallet…"
          : `Confirm ${buy ? "purchase" : "sale"}`;
  return (
    <Sheet title={buy ? `Buy ${asset.name}` : `Sell ${asset.name}`} open={open} onClose={() => !busy && t.close()}>
      {q && (
        <>
          {t.order?.refreshed && (
            <p role="status" className="mt-2 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
              The price was updated. Check the numbers and confirm again.
            </p>
          )}
          <dl className="mt-3 flex flex-col">
            <Row label={buy ? "You pay" : "You sell"}>{buy ? formatUsd(q.usd) : shares(q.shares)}</Row>
            <Row label="You get">{buy ? `≈ ${shares(q.shares, small)}` : `≈ ${usdPrecise(q.usd, small)}`}</Row>
            <Row label="At least">{buy ? shares(q.minReceived, small) : usdPrecise(q.minReceived, small)}</Row>
            <Row label="Price per share">
              {formatUsd(q.pricePerShare)}
              {t.ngnPerUsd != null && <span className="block text-xs font-normal text-muted">≈ {formatNgn(q.pricePerShare * t.ngnPerUsd)}</span>}
            </Row>
            <Row label={<>Price impact<Explain topic="impact" /></>} ink={IMPACT_INK[impactTone(q.impactPct)]}>
              {pct(q.impactPct)}
            </Row>
            <Row label={<>Max slippage<Explain topic="slippage" /></>}>{(q.slippageBps / 100).toFixed(1)}%</Row>
            <Row label="Network fee">
              {q.built?.gasless ? "No SOL needed for this trade" : t.orderCost ? feeLine(t.orderCost, q.solUsd, false) : "–"}
            </Row>
            {q.built?.gasless && <Row label="Jupiter fee (in the price)">{pct(q.feeBps / 100)}</Row>}
            <Row label="owó fee">Free during beta</Row>
          </dl>
          {t.orderSolProblem && (
            <p role="alert" className="mt-3 rounded-button bg-down-soft px-3 py-2 text-sm text-down">
              {t.orderSolProblem}
            </p>
          )}
          <button
            type="button"
            disabled={readOnly || busy || connecting || !!t.orderSolProblem}
            onClick={() => void t.confirm()}
            className="mt-4 h-12 w-full rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {button}
          </button>
          <p className="mt-2 text-center text-xs text-muted">
            {external ? "Your wallet will ask you to approve. " : ""}Prices can move; you get at least the amount above, or nothing happens.
          </p>
        </>
      )}
    </Sheet>
  );
}

function ResultSheet({ t, asset, side }: { t: Trade; asset: Asset; side: TradeSide }) {
  const r = t.result;
  const ok = r?.status === "success";
  const copy = r && r.status === "failed" ? TRADE_ERROR_COPY[r.error] : null;
  return (
    <Sheet title={ok ? "Done" : "Not completed"} open={t.stage === "done" && !!r} onClose={t.close}>
      {ok && r.status === "success" && (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <p className="font-display text-xl font-semibold">
            {side === "buy" ? "You bought" : "You sold"} {r.shares === null ? "" : `${sharesFmt.format(r.shares)} `}
            {r.shares === 1 ? "share" : "shares"} of {asset.name}
          </p>
          {r.usd !== null && (
            <p className="text-sm text-muted">
              {side === "buy" ? "Spent" : "Received"} {formatUsd(r.usd)}
            </p>
          )}
          <a href={`https://solscan.io/tx/${r.signature}`} target="_blank" rel="noreferrer" className="mt-1 text-sm font-semibold text-brand underline">
            View on Solscan
          </a>
          <button type="button" onClick={t.close} className="mt-3 h-[42px] w-full rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Done
          </button>
        </div>
      )}
      {copy && (
        <div className="flex flex-col gap-2 py-3">
          <p className="font-semibold">{copy.title}</p>
          <p className="text-sm text-muted">{copy.body}</p>
          {r?.signature && (
            <a href={`https://solscan.io/tx/${r.signature}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand underline">
              View on Solscan
            </a>
          )}
          <button type="button" onClick={t.close} className="mt-3 h-[42px] w-full rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
            Try again
          </button>
        </div>
      )}
    </Sheet>
  );
}

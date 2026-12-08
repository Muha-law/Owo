"use client";

import { feeLine, Row } from "@/components/trade/TradeForm";
import { Sheet } from "@/components/ui/Sheet";
import { formatUsd } from "@/lib/format";
import { shortAddress } from "@/lib/solana/address";
import { fromRaw } from "@/lib/trade/amounts";
import { USDC_DECIMALS } from "@/lib/trade/config";
import { PENDING_COPY, WITHDRAW_ERROR_COPY } from "@/lib/withdraw/errors";
import { useWithdraw, type Withdraw } from "./useWithdraw";

const WARNING = "Only send to a USDC address on the Solana network. Sending to the wrong network or address can't be undone.";

const EXCHANGES = "Quidax, Busha or a P2P exchange";

function CashOutCard() {
  return (
    <section aria-labelledby="cashout-title" className="mt-5 rounded-card border border-line bg-bg p-4">
      <h3 id="cashout-title" className="font-semibold">
        Cash out to naira
      </h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-2">
        <li>On {EXCHANGES}, copy your USDC deposit address on the Solana network.</li>
        <li>Withdraw here to that address.</li>
        <li>Sell the USDC for naira there and cash out to your bank.</li>
      </ol>
    </section>
  );
}

export function WithdrawSheet({ address, open, onClose, readOnly = false }: { address: string; open: boolean; onClose: () => void; readOnly?: boolean }) {
  const w = useWithdraw(address, open, readOnly);
  const busy = w.stage === "building" || w.stage === "signing" || w.stage === "sending";
  const close = () => {
    if (busy) return;
    w.reset();
    onClose();
  };
  const usd = w.raw ? fromRaw(w.raw, USDC_DECIMALS) : 0;
  const reviewing = w.stage === "review" || w.stage === "signing" || w.stage === "sending" || (w.stage === "building" && !!w.built);

  return (
    <Sheet title={w.stage === "done" ? (w.result?.status === "success" ? "Sent" : w.result?.status === "pending" ? "Still confirming" : "Not sent") : "Withdraw"} open={open} onClose={close}>
      {w.stage === "done" && w.result ? (
        <ResultView w={w} usd={usd} onDone={close} />
      ) : reviewing && w.built ? (
        <div className="mt-2">
          {w.refreshed && (
            <p role="status" className="mt-2 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
              The network fee was updated. Check the details and confirm again.
            </p>
          )}
          <dl className="mt-2 flex flex-col">
            <Row label="You send">{formatUsd(usd)} USDC</Row>
            <Row label="Network">Solana</Row>
            <Row label="Network fee">
              <span className="flex flex-col items-end">
                {feeLine(w.built.cost, w.built.solUsd, false)}
                {w.built.createsAccount && <span className="text-xs font-normal text-muted">incl. one-time USDC account setup for the recipient</span>}
              </span>
            </Row>
          </dl>
          <p className="mt-3 text-sm text-muted">To</p>
          <p className="mt-1 rounded-button border border-line bg-bg px-3 py-2.5 font-mono text-xs break-all">{w.recipient}</p>
          {w.built.recipient.kind === "wallet" && w.built.recipient.offCurve && (
            <p role="note" className="mt-2 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
              This address belongs to a program, not a personal wallet. Only continue if you know it can receive USDC.
            </p>
          )}
          <p role="alert" className="mt-3 rounded-button border border-down/30 bg-down-soft px-3 py-3 text-sm font-semibold text-down">
            {WARNING}
          </p>
          {w.builtSol && (
            <p role="alert" className="mt-3 rounded-button bg-down-soft px-3 py-2 text-sm text-down">
              {w.builtSol}
            </p>
          )}
          <button
            type="button"
            disabled={readOnly || busy || !w.canSign || !!w.builtSol}
            onClick={() => void w.confirm()}
            className="mt-4 h-12 w-full rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {readOnly
              ? "Read-only view: can't sign"
              : w.stage === "building"
                ? "Updating the fee…"
                : w.stage === "signing"
                  ? w.external
                    ? "Approve in your wallet…"
                    : "Signing…"
                  : w.stage === "sending"
                    ? "Sending on Solana…"
                    : !w.canSign
                      ? "Connecting your wallet…"
                      : `Confirm and send ${formatUsd(usd)}`}
          </button>
          <button type="button" disabled={busy} onClick={w.back} className="mt-2 h-11 w-full rounded-button text-sm font-semibold text-ink-2 hover:bg-bg disabled:opacity-50">
            Back
          </button>
        </div>
      ) : (
        <div className="mt-2">
          <p className="text-sm text-muted">Send USDC from your wallet to another Solana address.</p>
          <div className="mt-4 flex items-baseline justify-between">
            <label htmlFor="withdraw-amount" className="text-sm font-medium">
              Amount
            </label>
            <span className="text-xs text-muted tabular-nums">
              {w.balanceRaw === null ? "Loading…" : `${formatUsd(fromRaw(w.balanceRaw, USDC_DECIMALS))} available`}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 rounded-button border border-field px-3 focus-within:border-ink">
            <span aria-hidden="true" className="text-muted">
              $
            </span>
            <input
              id="withdraw-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={w.amount}
              onChange={(e) => w.setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              className="h-12 min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none tabular-nums"
            />
            <button type="button" onClick={w.setMax} disabled={w.balanceRaw === null} className="min-h-9 rounded-chip bg-bg px-3 text-xs font-semibold hover:bg-line disabled:opacity-50">
              Max
            </button>
          </div>
          {w.amountIssue && <p className="mt-1.5 text-sm text-down">{w.amountIssue}</p>}

          <div className="mt-4 flex items-baseline justify-between">
            <label htmlFor="withdraw-to" className="text-sm font-medium">
              To (USDC address on Solana)
            </label>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.readText().then((t) => w.setTo(t.trim()), () => {})}
              className="min-h-6 text-xs font-semibold text-brand hover:underline"
            >
              Paste
            </button>
          </div>
          <textarea
            id="withdraw-to"
            rows={2}
            spellCheck={false}
            autoComplete="off"
            placeholder="Solana address"
            value={w.to}
            onChange={(e) => w.setTo(e.target.value)}
            className="mt-1 w-full resize-none rounded-button border border-field px-3 py-2.5 font-mono text-xs break-all outline-none focus:border-ink"
          />
          {w.toProblem && <p className="mt-1.5 text-sm text-down">{w.toProblem}</p>}
          {w.self && (
            <p role="note" className="mt-1.5 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
              This is your own owó address. Sending to it only costs a network fee.
            </p>
          )}
          {w.preSol && <p className="mt-3 rounded-button bg-down-soft px-3 py-2 text-sm text-down">{w.preSol}</p>}

          <button
            type="button"
            disabled={!w.canReview}
            onClick={() => void w.review()}
            className="mt-4 h-12 w-full rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            {w.stage === "building" ? "Checking the address…" : "Review"}
          </button>
          <CashOutCard />
        </div>
      )}
    </Sheet>
  );
}

function ResultView({ w, usd, onDone }: { w: Withdraw; usd: number; onDone: () => void }) {
  const r = w.result!;
  const solscan = r.signature && (
    <a href={`https://solscan.io/tx/${r.signature}`} target="_blank" rel="noreferrer" className="mt-1 text-sm font-semibold text-brand underline">
      View on Solscan
    </a>
  );
  if (r.status === "success") {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <p className="font-display text-xl font-semibold">Sent {formatUsd(usd)} USDC</p>
        <p className="text-sm text-muted">to {shortAddress(w.recipient)}</p>
        {solscan}
        <button type="button" onClick={onDone} className="mt-3 h-[42px] w-full rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
          Done
        </button>
      </div>
    );
  }
  const copy = r.status === "pending" ? PENDING_COPY : WITHDRAW_ERROR_COPY[r.error];
  return (
    <div className="flex flex-col gap-2 py-3">
      <p className="font-semibold">{copy.title}</p>
      <p className="text-sm text-muted">{copy.body}</p>
      {solscan}
      <button type="button" onClick={r.status === "pending" ? onDone : w.reset} className="mt-3 h-[42px] w-full rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
        {r.status === "pending" ? "Close" : "Try again"}
      </button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { AssetTile } from "@/components/asset/AssetTile";
import { findAsset } from "@/lib/assets/registry";
import { useRiskConsent } from "@/components/legal/useRiskConsent";
import { feeLine, Row } from "@/components/trade/TradeForm";
import { Sheet } from "@/components/ui/Sheet";
import { formatUsd } from "@/lib/format";
import { fromRaw } from "@/lib/trade/amounts";
import { USDC_DECIMALS } from "@/lib/trade/config";
import { PENDING_COPY, WITHDRAW_ERROR_COPY } from "@/lib/withdraw/errors";
import { useEarn, type Earn, type EarnMode, type EarnPosition } from "./useEarn";
import { Explain } from "@/components/ui/Explain";

const usd = (raw: bigint | string | null) => (raw === null ? "…" : formatUsd(fromRaw(BigInt(raw), USDC_DECIMALS)));
const RISK = "Lending protocols carry smart-contract risk.";

/** Home's Earn section: Jupiter Lend's live USDC rate, the user's position and earnings, deposit and withdraw. */
export function EarnCard({ address, readOnly, position }: { address: string; readOnly: boolean; position: EarnPosition }) {
  const e = useEarn(address, readOnly, position);
  const [open, setOpen] = useState(false);
  const s = e.summary;
  const hasPosition = !!s && BigInt(s.assetsRaw) > BigInt(0);
  const start = (m: EarnMode) => {
    e.start(m);
    setOpen(true);
  };

  return (
    <section aria-labelledby="earn-title" className="rounded-[20px] border border-line bg-surface p-4 md:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="earn-title" className="flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
          <AssetTile asset={findAsset("usdc")!} size="xs" alone />
          Earn on your dollars
        </h2>
        {s && (
          <span className="text-sm font-semibold text-brand tabular-nums">
            {s.aprPercent.toFixed(2)}% a year
            <Explain topic="apr" />
          </span>
        )}
      </div>
      {e.failed ? (
        <p className="mt-2 text-sm text-muted">
          Couldn&apos;t load Earn right now.{" "}
          <button type="button" onClick={e.retry} className="font-semibold text-brand underline">
            Retry
          </button>
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            Lend USDC on Jupiter Lend. The rate is Jupiter&apos;s live yearly rate (APR) and changes all the time.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 tabular-nums">
            <div className="rounded-xl bg-bg px-3 py-2.5">
              <dt className="text-xs text-muted">In Earn</dt>
              <dd className="font-semibold">{usd(s?.assetsRaw ?? null)}</dd>
            </div>
            <div className="rounded-xl bg-bg px-3 py-2.5">
              <dt className="text-xs text-muted">Earned so far</dt>
              <dd className="font-semibold">{usd(s?.earningsRaw ?? null)}</dd>
            </div>
          </dl>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={!s} onClick={() => start("deposit")} className="h-11 flex-1 rounded-button bg-ink text-sm font-semibold text-surface hover:bg-brand disabled:opacity-50">
              Deposit
            </button>
            <button
              type="button"
              disabled={!hasPosition}
              onClick={() => start("withdraw")}
              className="h-11 flex-1 rounded-button border border-line-strong text-sm font-semibold hover:border-ink disabled:opacity-50"
            >
              Withdraw
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">
            {RISK} Your USDC is lent out; your wallet holds a receipt token, jlUSDC. Jupiter&apos;s Earn API is in beta. Counted in Total
            value.
          </p>
        </>
      )}
      <EarnSheet e={e} open={open} onClose={() => setOpen(false)} readOnly={readOnly} />
    </section>
  );
}

function EarnSheet({ e, open, onClose, readOnly }: { e: Earn; open: boolean; onClose: () => void; readOnly: boolean }) {
  const busy = e.stage === "building" || e.stage === "signing" || e.stage === "sending";
  const close = () => {
    if (busy) return;
    e.reset();
    onClose();
  };
  const deposit = e.mode === "deposit";
  const consent = useRiskConsent(open && deposit && !readOnly);
  const amountUsd = e.built ? fromRaw(BigInt(e.built.usdcRaw), USDC_DECIMALS) : e.raw ? fromRaw(e.raw, USDC_DECIMALS) : 0;
  const reviewing = e.stage === "review" || e.stage === "signing" || e.stage === "sending" || (e.stage === "building" && !!e.built);
  const verb = deposit ? "Deposit" : "Withdraw";
  const title =
    e.stage === "done" ? (e.result?.status === "success" ? "Done" : e.result?.status === "pending" ? "Still confirming" : "Not done") : `${verb} ${deposit ? "to" : "from"} Earn`;

  return (
    <Sheet title={title} open={open} onClose={close}>
      {e.stage === "done" && e.result ? (
        <ResultView e={e} amountUsd={amountUsd} onDone={close} />
      ) : reviewing && e.built ? (
        <div className="mt-2">
          {e.refreshed && (
            <p role="status" className="mt-2 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
              The details were updated. Check them and confirm again.
            </p>
          )}
          <dl className="mt-2 flex flex-col">
            <Row label={deposit ? "You deposit" : "You withdraw"}>
              {deposit ? "" : "≈ "}
              {formatUsd(amountUsd)} USDC
            </Row>
            <Row label={<>Rate now (APR)<Explain topic="apr" /></>}>{e.summary ? `${e.summary.aprPercent.toFixed(2)}% a year, variable` : "…"}</Row>
            <Row label="Network fee">
              <span className="flex flex-col items-end">
                {feeLine(e.built.cost, e.built.solUsd, false)}
                {e.built.createsAccount && <span className="text-xs font-normal text-muted">incl. one-time Earn account setup</span>}
              </span>
            </Row>
          </dl>
          <p role="note" className="mt-3 rounded-button bg-warn-bg px-3 py-2 text-sm text-warn-ink">
            {RISK} The rate can go up or down.{" "}
            {deposit ? "Jupiter limits how much can be withdrawn at once, so you may have to wait to take it out." : ""}
          </p>
          {e.builtSol && (
            <p role="alert" className="mt-3 rounded-button bg-down-soft px-3 py-2 text-sm text-down">
              {e.builtSol}
            </p>
          )}
          <button
            type="button"
            disabled={readOnly || busy || !e.canSign || !!e.builtSol}
            onClick={() => void e.confirm()}
            className="mt-4 h-12 w-full rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {readOnly
              ? "Read-only view: can't sign"
              : e.stage === "building"
                ? "Updating…"
                : e.stage === "signing"
                  ? e.external
                    ? "Approve in your wallet…"
                    : "Signing…"
                  : e.stage === "sending"
                    ? "Sending on Solana…"
                    : !e.canSign
                      ? "Connecting your wallet…"
                      : `Confirm ${verb.toLowerCase()} ${formatUsd(amountUsd)}`}
          </button>
          <button type="button" disabled={busy} onClick={e.back} className="mt-2 h-11 w-full rounded-button text-sm font-semibold text-ink-2 hover:bg-bg disabled:opacity-50">
            Back
          </button>
        </div>
      ) : (
        <div className="mt-2">
          <div className="mt-2 flex items-baseline justify-between">
            <label htmlFor="earn-amount" className="text-sm font-medium">
              Amount
            </label>
            <span className="text-xs text-muted tabular-nums">
              {e.availableRaw === null ? "Loading…" : `${usd(e.availableRaw)} ${deposit ? "in your wallet" : "in Earn"}`}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 rounded-button border border-field px-3 focus-within:border-ink">
            <span aria-hidden="true" className="text-muted">
              $
            </span>
            <input
              id="earn-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={e.amount}
              onChange={(ev) => e.setAmount(ev.target.value.replace(/[^\d.]/g, ""))}
              className="h-12 min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none tabular-nums"
            />
            <button type="button" onClick={e.setMax} disabled={e.availableRaw === null} className="min-h-9 rounded-chip bg-bg px-3 text-xs font-semibold hover:bg-line disabled:opacity-50">
              Max
            </button>
          </div>
          {e.amountIssue && <p className="mt-1.5 text-sm text-down">{e.amountIssue}</p>}
          {e.preSol && <p className="mt-3 rounded-button bg-down-soft px-3 py-2 text-sm text-down">{e.preSol}</p>}
          {consent.box && <div className="mt-3">{consent.box}</div>}
          <button
            type="button"
            disabled={!e.canReview || !consent.ok}
            onClick={() => void e.review()}
            className="mt-4 h-12 w-full rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            {e.stage === "building" ? "Preparing…" : "Review"}
          </button>
          <p className="mt-3 text-xs text-muted">{RISK}</p>
        </div>
      )}
    </Sheet>
  );
}

function ResultView({ e, amountUsd, onDone }: { e: Earn; amountUsd: number; onDone: () => void }) {
  const r = e.result!;
  const solscan = r.signature && (
    <a href={`https://solscan.io/tx/${r.signature}`} target="_blank" rel="noreferrer" className="mt-1 text-sm font-semibold text-brand underline">
      View on Solscan
    </a>
  );
  if (r.status === "success") {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <p className="font-display text-xl font-semibold">
          {e.mode === "deposit" ? `Deposited ${formatUsd(amountUsd)} to Earn` : `Withdrew ${formatUsd(amountUsd)} from Earn`}
        </p>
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
      <button type="button" onClick={r.status === "pending" ? onDone : e.reset} className="mt-3 h-[42px] w-full rounded-[10px] bg-ink text-sm font-semibold text-surface hover:bg-brand">
        {r.status === "pending" ? "Close" : "Try again"}
      </button>
    </div>
  );
}

import { getSignatureFromTransaction, getTransactionDecoder } from "@solana/kit";
import type { EarnBuildResult } from "@/lib/earn/build";
import { EARN, type LegRecord } from "@/lib/payday/split";
import { DEFAULT_SLIPPAGE_BPS } from "@/lib/trade/config";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";
import { isUserRejection, TRADE_ERROR_COPY, type TradeErrorKind } from "@/lib/trade/errors";
import type { TradeQuote } from "@/lib/trade/quote";
import type { TradeResult } from "@/lib/trade/service";
import { WITHDRAW_ERROR_COPY } from "@/lib/withdraw/errors";
import type { SendResult } from "@/lib/withdraw/send";

export interface LegDeps {
  address: string;
  sign: (transaction: Uint8Array) => Promise<Uint8Array>;
  /** Our split route for this payment: POST claims a leg, PATCH records how it ended. */
  record: (method: "POST" | "PATCH", body: object) => Promise<Response>;
}

/** `signed: false`: nothing was sent and the leg is free again. Signed legs are final, whatever happened. */
type Signed = { signed: true; status: Exclude<LegRecord["status"], "started">; signature: string | null; message: string | null };
export type LegOutcome = { signed: false; rejected: boolean; message: string } | Signed;

const unsigned = (message: string, rejected = false): LegOutcome => ({ signed: false, rejected, message });
const json = (body: object): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const NOT_BUILT = "We couldn't prepare this part, so nothing was sent and the money is still in your dollars. Wait a moment, then confirm again.";
/** Jupiter errors that prove nothing was swapped. After any other, the trade might still land. */
const DEFINITE: TradeErrorKind[] = ["slippage", "insufficient_funds", "insufficient_sol"];

/** The transaction's signature, if its fee payer has signed (a gasless order's hasn't yet). */
function signatureOf(signed: Uint8Array): string | null {
  try {
    return getSignatureFromTransaction(getTransactionDecoder().decode(signed));
  } catch {
    return null;
  }
}

/**
 * One leg through the same routes as Buy and Earn: build, claim, sign, send, record. Runs only after the user's confirm
 * tap, never retries. `shown` is the quote they confirmed: a price worse than its minimum stops the leg before signing.
 */
export async function runLeg(leg: { to: string; raw: string }, shown: TradeQuote | null, d: LegDeps): Promise<LegOutcome> {
  let transaction: string;
  let send: (signedTransaction: string) => Promise<Response>;
  try {
    if (leg.to === EARN) {
      const res = await fetch("/api/earn/build", json({ from: d.address, action: "deposit", amount: leg.raw }));
      const r = res.ok ? ((await res.json()) as EarnBuildResult) : null;
      if (!r?.ok) return unsigned(r ? WITHDRAW_ERROR_COPY[r.error].body : NOT_BUILT);
      const { lastValidBlockHeight } = r.built;
      transaction = r.built.transaction;
      // kind and usd only feed the admin counters, as in Earn.
      send = (signedTransaction) => fetch("/api/earn/send", json({ from: d.address, signedTransaction, lastValidBlockHeight, kind: "deposit", usd: Number(leg.raw) / 1e6 }));
    } else {
      const res = await fetch(`/api/trade/quote?asset=${encodeURIComponent(leg.to)}&side=buy&amount=${leg.raw}&slippageBps=${DEFAULT_SLIPPAGE_BPS}&taker=${d.address}`);
      const q = res.ok ? ((await res.json()) as TradeQuote) : null;
      if (!q || q.problem || !q.built) return unsigned(q?.problem ? TRADE_ERROR_COPY[q.problem].body : NOT_BUILT);
      if (Math.round(q.usd * 1e6) !== Number(leg.raw)) return unsigned(NOT_BUILT); // must spend exactly this leg
      if (!shown || q.shares < shown.minReceived) return unsigned("Price protection: the price got more than 0.5% worse than the one you confirmed, so this part wasn't bought and the money is still in your dollars. Check the new price, then confirm again.");
      transaction = q.built.transaction;
      send = (signedTransaction) => fetch("/api/trade/execute", json({ asset: leg.to, side: "buy", requestId: q.requestId, signedTransaction }));
    }
    const claim = await d.record("POST", { to: leg.to, raw: leg.raw });
    if (!claim.ok) return unsigned(claim.status === 409 ? "This part already ran, or your split changed. Reload the page." : NOT_BUILT);
  } catch {
    return unsigned(NOT_BUILT);
  }

  let signed: Uint8Array;
  try {
    signed = await d.sign(fromBase64(transaction));
  } catch (err) {
    console.error("[payday] signing failed", err);
    await d.record("PATCH", { to: leg.to, status: "released" }).catch(() => null);
    const rejected = isUserRejection(err);
    return unsigned(rejected ? "You cancelled. Nothing was sent." : "Your wallet couldn't sign this part. Nothing was sent.", rejected);
  }

  const outcome = await read(send(toBase64(signed)), signatureOf(signed), leg.to !== EARN);
  await d.record("PATCH", { to: leg.to, status: outcome.status, signature: outcome.signature }).catch(() => null);
  return outcome;
}

async function read(sent: Promise<Response>, signature: string | null, jupiter: boolean): Promise<Signed> {
  const res = await sent.catch(() => null);
  // 400/429: refused before sending. No answer or a server error: it may have been sent, so never say it wasn't.
  if (res?.status === 400 || res?.status === 429) return { signed: true, status: "failed", signature: null, message: "It wasn't sent. You can do this part yourself from Buy or Earn." };
  const r = res?.ok ? ((await res.json().catch(() => null)) as TradeResult | SendResult | null) : null;
  if (r?.status === "success") return { signed: true, status: "success", signature: r.signature, message: null };
  // Our own sender says "failed" only once it can't land; Jupiter's answer can be less sure.
  if (r?.status === "failed" && (!jupiter || DEFINITE.includes(r.error as TradeErrorKind)))
    return { signed: true, status: "failed", signature: r.signature, message: "It didn't go through, so the money is still in your dollars." };
  return { signed: true, status: "pending", signature: r?.signature ?? signature, message: "Not confirmed yet. It may still go through: check Activity or Solscan before doing it again yourself." };
}

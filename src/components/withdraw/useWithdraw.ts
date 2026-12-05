"use client";

import { useEffect, useState } from "react";
import { isAddress } from "@solana/kit";
import { useSession } from "@/components/auth/session";
import type { WalletBalances } from "@/components/trade/useTrade";
import { getJson } from "@/lib/getJson";
import { estimateSolCost, solProblem, toRaw } from "@/lib/trade/amounts";
import { USDC_DECIMALS } from "@/lib/trade/config";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";
import { isUserRejection } from "@/lib/trade/errors";
import type { BuildResult, BuiltWithdraw } from "@/lib/withdraw/build";
import type { WithdrawErrorKind } from "@/lib/withdraw/errors";
import { withdrawAmountProblem } from "@/lib/withdraw/rules";
import type { SendResult } from "@/lib/withdraw/send";

type Stage = "edit" | "building" | "review" | "signing" | "sending" | "done";
type Result = SendResult | { status: "pending"; signature: null };

/** A built transfer older than this is rebuilt (fresh blockhash) and shown again before signing. */
const BUILT_MAX_AGE_MS = 45_000;
/** Only called from tap handlers, never during render. */
const now = () => Date.now();

/** Raw units → the exact decimal string ("12.345678"), so Max sends the whole balance with no rounding. */
export const rawToString = (raw: bigint) => {
  const s = raw.toString().padStart(USDC_DECIMALS + 1, "0");
  return `${s.slice(0, -USDC_DECIMALS)}.${s.slice(-USDC_DECIMALS)}`.replace(/\.?0+$/, "");
};

/**
 * Withdraw USDC to another Solana address. Nothing is built without the Review tap, and nothing is signed or sent
 * without the Confirm tap.
 */
export function useWithdraw(address: string, open: boolean, readOnly: boolean) {
  const session = useSession();
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const [wallet, setWallet] = useState<WalletBalances | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getJson<WalletBalances>(`/api/wallet/${address}/balances`).then((w) => !cancelled && w && setWallet(w));
    return () => {
      cancelled = true;
    };
  }, [address, open, version]);

  const balanceRaw = wallet ? BigInt(wallet.raw.usdc ?? "0") : null;
  const raw = toRaw(amount, USDC_DECIMALS);
  const recipient = to.trim();
  const toValid = isAddress(recipient);
  const toProblem = recipient && !toValid ? "That isn't a Solana address. Check you copied all of it." : null;
  const self = toValid && recipient === address;
  const amountIssue = amount ? withdrawAmountProblem(raw, balanceRaw) : null;
  const preSol = wallet ? solProblem(estimateSolCost(false), wallet.solLamports) : null;

  const [stage, setStage] = useState<Stage>("edit");
  const [built, setBuilt] = useState<{ b: BuiltWithdraw; at: number; refreshed: boolean } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const fail = (error: WithdrawErrorKind) => {
    setResult({ status: "failed", error, signature: null });
    setStage("done");
  };

  const build = async (): Promise<BuiltWithdraw | null> => {
    const res = await fetch("/api/withdraw/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: address, to: recipient, amount: raw!.toString() }),
    }).catch(() => null);
    if (!res?.ok) {
      fail(res?.status === 429 || res?.status === 503 ? "busy" : "unknown");
      return null;
    }
    const r = (await res.json()) as BuildResult;
    if (!r.ok) {
      fail(r.error);
      return null;
    }
    return r.built;
  };

  const review = async () => {
    setStage("building");
    const b = await build();
    if (!b) return;
    setBuilt({ b, at: now(), refreshed: false });
    setStage("review");
  };

  const confirm = async () => {
    if (!built || readOnly) return;
    if (now() - built.at > BUILT_MAX_AGE_MS) {
      setStage("building");
      const b = await build();
      if (!b) return;
      setBuilt({ b, at: now(), refreshed: true });
      setStage("review");
      return; // the user checks the new fee and taps again
    }
    setStage("signing");
    let signed: Uint8Array;
    try {
      signed = await session.signTransaction(fromBase64(built.b.transaction));
    } catch (err) {
      console.error("[withdraw] signing failed", err);
      return fail(isUserRejection(err) ? "rejected" : "unknown");
    }
    setStage("sending");
    const res = await fetch("/api/withdraw/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: address, signedTransaction: toBase64(signed), lastValidBlockHeight: built.b.lastValidBlockHeight }),
    }).catch(() => null);
    setVersion((n) => n + 1);
    // 400/429: refused before sending. No answer or a server error: it may have been sent, so never say it wasn't.
    if (res && (res.status === 400 || res.status === 429)) return fail(res.status === 429 ? "busy" : "unknown");
    if (!res?.ok) {
      setResult({ status: "pending", signature: null });
      setStage("done");
      return;
    }
    setResult((await res.json()) as SendResult);
    setStage("done");
  };

  const back = () => {
    setStage("edit");
    setBuilt(null);
  };
  const reset = () => {
    if (result?.status === "success") {
      setAmount("");
      setTo("");
    }
    setResult(null);
    back();
  };

  return {
    amount,
    setAmount,
    setMax: () => balanceRaw !== null && setAmount(rawToString(balanceRaw)),
    to,
    setTo,
    recipient,
    balanceRaw,
    raw,
    toProblem,
    self,
    amountIssue,
    preSol,
    canReview: !!raw && raw > BigInt(0) && !withdrawAmountProblem(raw, balanceRaw) && toValid && !preSol && stage === "edit",
    stage,
    built: built?.b ?? null,
    refreshed: built?.refreshed ?? false,
    builtSol: built && wallet ? solProblem(built.b.cost, wallet.solLamports) : null,
    result,
    review,
    confirm,
    back,
    reset,
    external: !session.embedded,
    canSign: session.canSign,
  };
}

export type Withdraw = ReturnType<typeof useWithdraw>;

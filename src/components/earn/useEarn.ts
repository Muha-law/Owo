"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";
import type { WalletBalances } from "@/components/trade/useTrade";
import { rawToString } from "@/components/withdraw/useWithdraw";
import { getJson } from "@/lib/getJson";
import type { BuiltEarn, EarnAction, EarnBuildResult } from "@/lib/earn/build";
import type { EarnSummary } from "@/lib/earn/lend";
import { estimateSolCost, solProblem, toRaw } from "@/lib/trade/amounts";
import { USDC_DECIMALS } from "@/lib/trade/config";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";
import { isUserRejection } from "@/lib/trade/errors";
import type { WithdrawErrorKind } from "@/lib/withdraw/errors";
import { withdrawAmountProblem } from "@/lib/withdraw/rules";
import type { SendResult } from "@/lib/withdraw/send";

type Stage = "edit" | "building" | "review" | "signing" | "sending" | "done";
export type EarnMode = "deposit" | "withdraw";
type Result = SendResult | { status: "pending"; signature: null };

/** A built transaction older than this is rebuilt (fresh blockhash) and shown again before signing. */
const BUILT_MAX_AGE_MS = 45_000;
/** Only called from tap handlers, never during render. */
const now = () => Date.now();

/**
 * Jupiter Lend Earn for one wallet: the live rate and position, and deposit/withdraw. Nothing is built without the
 * Review tap, and nothing is signed or sent without the Confirm tap.
 */
export interface EarnPosition {
  summary: EarnSummary | null;
  failed: boolean;
  /** Reloads the position (and, on Home, the balances it's added to). */
  refresh: () => void;
}

/** The wallet's Earn position and rate; Home shares it between Total value and the Earn card. Reloads on focus. */
export function useEarnSummary(address: string | null) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ address: string; summary: EarnSummary | null } | null>(null);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const load = () => void getJson<EarnSummary>(`/api/earn?address=${address}`).then((summary) => !cancelled && setState({ address, summary }));
    load();
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
    };
  }, [address, version]);
  const current = state?.address === address ? state : null; // never another wallet's position
  return { summary: current?.summary ?? null, failed: !!current && !current.summary, reload: () => setVersion((n) => n + 1) };
}

export function useEarn(address: string | null, readOnly: boolean, position: EarnPosition) {
  const session = useSession();
  const [version, setVersion] = useState(0);
  const { summary, failed } = position;
  const [wallet, setWallet] = useState<WalletBalances | null>(null);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    void getJson<WalletBalances>(`/api/wallet/${address}/balances`).then((w) => !cancelled && w && setWallet(w));
    return () => {
      cancelled = true;
    };
  }, [address, version]);

  const [mode, setMode] = useState<EarnMode>("deposit");
  const [amount, setAmountRaw] = useState("");
  const [all, setAll] = useState(false); // withdraw everything: redeem every share, no dust left
  const setAmount = (v: string) => {
    setAmountRaw(v);
    setAll(false);
  };
  const walletRaw = wallet ? BigInt(wallet.raw.usdc ?? "0") : null;
  const positionRaw = summary ? BigInt(summary.assetsRaw) : null;
  const availableRaw = mode === "deposit" ? walletRaw : positionRaw;
  const raw = toRaw(amount, USDC_DECIMALS);
  const amountIssue = amount ? withdrawAmountProblem(raw, availableRaw) : null;
  const preSol = wallet ? solProblem(estimateSolCost(false), wallet.solLamports) : null;

  const [stage, setStage] = useState<Stage>("edit");
  const [built, setBuilt] = useState<{ b: BuiltEarn; at: number; refreshed: boolean } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const fail = (error: WithdrawErrorKind) => {
    setResult({ status: "failed", error, signature: null });
    setStage("done");
  };

  const build = async (): Promise<BuiltEarn | null> => {
    const action: EarnAction = mode === "deposit" ? "deposit" : all ? "withdraw_all" : "withdraw";
    const res = await fetch("/api/earn/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: address, action, ...(action === "withdraw_all" ? {} : { amount: raw!.toString() }) }),
    }).catch(() => null);
    if (!res?.ok) {
      fail(res?.status === 429 || res?.status === 503 ? "busy" : "unknown");
      return null;
    }
    const r = (await res.json()) as EarnBuildResult;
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
      return; // the user checks the new numbers and taps again
    }
    setStage("signing");
    let signed: Uint8Array;
    try {
      signed = await session.signTransaction(fromBase64(built.b.transaction));
    } catch (err) {
      console.error("[earn] signing failed", err);
      return fail(isUserRejection(err) ? "rejected" : "unknown");
    }
    setStage("sending");
    const res = await fetch("/api/earn/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // kind and usd only feed the admin counters (Earn deposits).
      body: JSON.stringify({ from: address, signedTransaction: toBase64(signed), lastValidBlockHeight: built.b.lastValidBlockHeight, kind: mode, usd: Number(amount) || undefined }),
    }).catch(() => null);
    setVersion((n) => n + 1);
    position.refresh();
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
    if (result?.status === "success") setAmount("");
    setResult(null);
    back();
  };
  const start = (m: EarnMode) => {
    setMode(m);
    setAmount("");
    setResult(null);
    back();
  };

  return {
    summary,
    failed,
    retry: position.refresh,
    mode,
    start,
    amount,
    setAmount,
    setMax: () => {
      if (availableRaw === null) return;
      setAmountRaw(rawToString(availableRaw));
      setAll(mode === "withdraw");
    },
    availableRaw,
    raw,
    amountIssue,
    preSol,
    canReview: !!raw && raw > BigInt(0) && !withdrawAmountProblem(raw, availableRaw) && !preSol && stage === "edit",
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

export type Earn = ReturnType<typeof useEarn>;

"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";

type Built = {
  sponsored: boolean;
  privyChain: "solana:devnet" | "solana:mainnet";
  transaction: string;
  lastValidBlockHeight: number;
  mac?: string;
  quotedLamports?: number;
  feeRaw?: string;
  setupRaw?: string;
  repaymentRaw?: string;
  feeWallet?: string;
  swap?: { inAmount: string; outAmount: string; minOut: string };
};
type Action = "self" | "withdraw" | "swap";

const usd = (raw: string | undefined) => `$${(Number(raw ?? 0) / 1e6).toFixed(2)}`;
const toRaw = (dollars: string) => (/^\d+(\.\d{1,6})?$/.test(dollars) ? String(Math.round(Number(dollars) * 1e6)) : null);

/**
 * Build → explicit confirm tap → wallet signs → server checks, co-signs and sends. If sponsoring can't be built, it
 * offers the user-pays-SOL transaction instead; after signing there is never an automatic retry.
 */
export function SponsorTest({ network, swaps }: { network: "devnet" | "mainnet"; swaps: boolean }) {
  const session = useSession();
  const [action, setAction] = useState<Action>("self");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("0.10");
  const [asset, setAsset] = useState("apple");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [built, setBuilt] = useState<Built | null>(null);
  const [fallbackOffer, setFallbackOffer] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (body: object) => {
    const token = await session.getAccessToken();
    const res = await fetch("/api/sponsor", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ from: session.address, ...body }),
    });
    return res.json();
  };

  const build = async (sponsored: boolean) => {
    const amountRaw = action === "withdraw" ? toRaw(amount) : undefined;
    if (action === "withdraw" && !amountRaw) return setStatus("Enter an amount like 0.10");
    const swap = action === "swap" ? { asset: asset.trim(), side, amount: amount.trim() } : {};
    setBusy(true);
    setBuilt(null);
    setFallbackOffer(null);
    setStatus("Building…");
    const r = await call({ step: "build", action, to: action === "withdraw" ? to.trim() : undefined, amountRaw, sponsored, ...swap }).catch(() => ({
      ok: false,
      error: "network error",
    }));
    if (r.ok) {
      setBuilt(r);
      setStatus("");
    } else {
      const message = typeof r.error === "string" ? r.error : (r.error?.message ?? "Failed");
      setStatus(message);
      if (sponsored && action !== "swap" && message.startsWith("Sponsoring unavailable")) setFallbackOffer(message);
    }
    setBusy(false);
  };

  const confirm = async () => {
    if (!built) return;
    setBusy(true);
    try {
      setStatus("Waiting for your wallet to sign…");
      const signed = await session.signTransaction(fromBase64(built.transaction), built.privyChain);
      setStatus("Server is checking, co-signing and sending…");
      const r = await call({
        step: "send",
        sponsored: built.sponsored,
        kind: action === "swap" ? "swap" : undefined,
        signedTransaction: toBase64(signed),
        lastValidBlockHeight: built.lastValidBlockHeight,
        mac: built.mac,
        quotedLamports: built.quotedLamports,
      });
      setStatus(JSON.stringify(r));
      setBuilt(null);
    } catch (e) {
      setStatus(`Not sent: ${e instanceof Error ? e.message : "signing failed"}`);
    }
    setBusy(false);
  };

  if (!session.address) return <p className="p-6">Log in first.</p>;
  const setup = built?.sponsored && Number(built.setupRaw) > 0;
  return (
    <div className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-xl font-semibold">Sponsored fee test ({network})</h1>
      <p className="break-all text-sm text-muted">Your wallet: {session.address}</p>
      <div className="flex gap-2">
        {(swaps ? (["self", "withdraw", "swap"] as const) : (["self", "withdraw"] as const)).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={action === a}
            onClick={() => (setAction(a), setBuilt(null))}
            className={`h-11 rounded-[10px] border px-4 text-sm font-semibold ${action === a ? "border-ink" : "border-line"}`}
          >
            {a === "self" ? "$0.01 to myself" : a === "withdraw" ? "Withdraw" : "Swap"}
          </button>
        ))}
      </div>
      {action === "withdraw" && (
        <div className="space-y-2">
          <label className="block text-sm">
            To (a {network} wallet address)
            <input value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 h-11 w-full rounded-[10px] border border-line px-3 font-mono text-xs" />
          </label>
          <label className="block text-sm">
            Amount (USDC)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="mt-1 h-11 w-full rounded-[10px] border border-line px-3" />
          </label>
        </div>
      )}
      {action === "swap" && (
        <div className="space-y-2">
          <label className="block text-sm">
            Asset id (as in /asset/…)
            <input value={asset} onChange={(e) => setAsset(e.target.value)} className="mt-1 h-11 w-full rounded-[10px] border border-line px-3" />
          </label>
          <div className="flex gap-2">
            {(["buy", "sell"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={side === s} onClick={() => (setSide(s), setBuilt(null))} className={`h-11 rounded-[10px] border px-4 text-sm font-semibold ${side === s ? "border-ink" : "border-line"}`}>
                {s === "buy" ? "Buy" : "Sell"}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            {side === "buy" ? "Amount (USDC)" : "Shares to sell"}
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="mt-1 h-11 w-full rounded-[10px] border border-line px-3" />
          </label>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => build(true)} className="h-11 rounded-[10px] border border-line px-4 text-sm font-semibold">
        Build (owó pays the SOL)
      </button>
      {action === "swap" && status.startsWith("Sponsoring unavailable") && (
        <a href={`/asset/${asset.trim()}`} className="ml-2 inline-flex h-11 items-center rounded-[10px] border border-line px-4 text-sm font-semibold">
          Use the normal {side === "buy" ? "Buy" : "Sell"} (you pay SOL)
        </a>
      )}
      {fallbackOffer && (
        <button type="button" disabled={busy} onClick={() => build(false)} className="ml-2 h-11 rounded-[10px] border border-line px-4 text-sm font-semibold">
          Pay the fee in SOL instead
        </button>
      )}
      {built && (
        <div className="space-y-2 rounded-2xl border border-line p-4 text-sm">
          <p>
            {action === "self"
              ? "Send $0.01 USDC to yourself"
              : action === "swap"
                ? `${side === "buy" ? `Buy ${asset} with ${amount}` : `Sell ${amount} ${asset} shares`} (raw in ${built.swap?.inAmount}, out ≈ ${built.swap?.outAmount}, at least ${built.swap?.minOut})`
                : `Send ${amount} USDC to ${to.slice(0, 4)}…${to.slice(-4)}`}
          </p>
          {built.sponsored ? (
            <>
              <p>Network fee {usd(built.feeRaw)}, paid in USDC</p>
              {setup && <p>+{usd(built.setupRaw)} one-time account setup</p>}
              <p className="text-xs text-muted">
                Total repaid to owó&apos;s fee wallet: {usd(built.repaymentRaw)} ({built.quotedLamports} lamports)
              </p>
            </>
          ) : (
            <p>You pay the network fee in SOL.</p>
          )}
          <button type="button" disabled={busy} onClick={confirm} className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-surface">
            Confirm and send
          </button>
        </div>
      )}
      {status && <p className="break-all font-mono text-xs">{status}</p>}
    </div>
  );
}

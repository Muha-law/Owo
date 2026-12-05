"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";

type Built = { transaction: string; mac: string; lastValidBlockHeight: number; repaymentRaw: string; feeLamports: number; feeWallet: string };

const usd = (raw: string) => `$${(Number(raw) / 1e6).toFixed(6)}`;

/** Build → explicit confirm tap → wallet signs → server checks, co-signs and sends. */
export function SponsorTest() {
  const session = useSession();
  const [built, setBuilt] = useState<Built | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (body: object) => {
    const token = await session.getAccessToken();
    const res = await fetch("/api/sponsor/test", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ from: session.address, ...body }),
    });
    return res.json();
  };

  const build = async () => {
    setBusy(true);
    setBuilt(null);
    setStatus("Building…");
    const r = await call({ step: "build" }).catch(() => ({ ok: false, error: "network error" }));
    if (r.ok) {
      setBuilt(r);
      setStatus("");
    } else setStatus(typeof r.error === "string" ? r.error : (r.error?.message ?? "Failed"));
    setBusy(false);
  };

  const confirm = async () => {
    if (!built) return;
    setBusy(true);
    try {
      setStatus("Waiting for your wallet to sign…");
      const signed = await session.signTransaction(fromBase64(built.transaction));
      setStatus("Server is checking, co-signing and sending…");
      const r = await call({ step: "send", signedTransaction: toBase64(signed), mac: built.mac, lastValidBlockHeight: built.lastValidBlockHeight });
      setStatus(JSON.stringify(r));
      setBuilt(null);
    } catch (e) {
      setStatus(`Not sent: ${e instanceof Error ? e.message : "signing failed"}`);
    }
    setBusy(false);
  };

  if (!session.address) return <p className="p-6">Log in first.</p>;
  return (
    <div className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-xl font-semibold">Sponsored fee test (dev only)</h1>
      <p className="text-sm text-muted">
        Sends $0.01 USDC from your wallet to itself. owó&apos;s fee wallet pays the SOL fee, and you repay it in USDC in the same
        transaction.
      </p>
      <button type="button" disabled={busy} onClick={build} className="h-11 rounded-[10px] border border-line px-4 text-sm font-semibold">
        Build test transaction
      </button>
      {built && (
        <div className="space-y-2 rounded-2xl border border-line p-4 text-sm">
          <p className="break-all">From and to: {session.address}</p>
          <p>Amount: $0.010000 USDC (to yourself)</p>
          <p className="break-all">
            Network fee paid by fee wallet {built.feeWallet}: {built.feeLamports} lamports
          </p>
          <p>You repay: {usd(built.repaymentRaw)} USDC</p>
          <button type="button" disabled={busy} onClick={confirm} className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-surface">
            Confirm and send
          </button>
        </div>
      )}
      {status && <p className="break-all font-mono text-xs">{status}</p>}
    </div>
  );
}

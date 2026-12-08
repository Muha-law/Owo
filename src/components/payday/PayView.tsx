"use client";

import { useEffect, useState } from "react";
import { getBase58Decoder } from "@solana/kit";
import { useConnectWallet } from "@privy-io/react-auth";
import { useSignAndSendTransaction, useWallets } from "@privy-io/react-auth/solana";
import { QRCodeSVG } from "qrcode.react";
import { CopyButton } from "@/components/ui/CopyButton";
import { dollars, type PublicRequest } from "@/lib/payday/request";
import { shortAddress } from "@/lib/solana/address";

const POLL_MS = 4_000;
const POLL_FOR_MS = 20 * 60_000;
const BUTTON = "min-h-11 rounded-button px-4 font-semibold";

/** Public payment page: who and what, a Solana Pay QR, a wallet button, and a live "paid" once the chain shows it. */
export function PayView({ id }: { id: string }) {
  const [req, setReq] = useState<PublicRequest | null | "missing">(null);
  const paid = req !== null && req !== "missing" && req.paid;

  // Polls while the tab is visible and unpaid; the server checks the chain at most every 5 seconds.
  useEffect(() => {
    if (paid) return;
    const started = Date.now();
    let live = true;
    const load = async () => {
      if (document.visibilityState !== "visible" || Date.now() - started > POLL_FOR_MS) return;
      const res = await fetch(`/api/pay/${id}`).catch(() => null);
      if (!live || !res) return;
      if (res.status === 404) return setReq("missing");
      if (res.ok) setReq((await res.json()) as PublicRequest);
    };
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, paid]);

  if (req === "missing") return <p className="py-20 text-center text-muted">This payment link doesn&apos;t exist.</p>;
  if (!req) return <span className="mx-auto block h-96 max-w-md animate-pulse rounded-card bg-line" aria-busy="true" role="status" aria-label="Loading" />;

  const amount = `$${dollars(req.cents)}`;
  return (
    <section className="mx-auto flex max-w-md flex-col gap-5 rounded-card border border-line bg-surface p-5">
      <h1 className="text-xl font-semibold text-ink">
        Pay {req.name} {amount}
        <span className="block text-base font-normal text-ink-2">for {req.description}</span>
      </h1>

      {req.paid ? (
        <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold text-brand-deep">
          Paid. Thank you! {req.name} has received {amount}.
        </p>
      ) : (
        <>
          <div className="mx-auto rounded-xl bg-white p-3">
            <QRCodeSVG value={req.url} size={200} marginSize={0} title={`Solana Pay QR code: ${amount} USDC`} />
          </div>
          <p className="text-center text-sm text-muted">Scan with Phantom, Solflare or any Solana Pay wallet. Pays {amount} in USDC on Solana.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a href={req.url} className={`${BUTTON} inline-flex items-center border border-line`}>
              Open in wallet app
            </a>
            {process.env.NEXT_PUBLIC_PRIVY_APP_ID && <WalletPay id={id} amount={amount} name={req.name} />}
          </div>
          <p role="status" className="text-center text-xs text-muted">
            Waiting for payment… this page updates by itself.
          </p>
        </>
      )}

      <div className="flex justify-center">
        <CopyButton text={typeof window === "undefined" ? "" : window.location.href} what="payment link" />
      </div>
    </section>
  );
}

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * Pays from a browser wallet (Phantom, Solflare: Wallet Standard, through Privy's connectors already in the app).
 * The payer taps once to confirm here and again in their wallet; nothing is ever retried by itself.
 */
function WalletPay({ id, amount, name }: { id: string; amount: string; name: string }) {
  const { connectWallet } = useConnectWallet();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  // External wallets only: an owó embedded wallet signs through the app's own Buy/Withdraw flows.
  const wallet = wallets.find((w) => !(w.standardWallet as { isPrivyWallet?: boolean }).isPrivyWallet);
  const [state, setState] = useState<{ step: "idle" | "confirm" | "sending" } | { step: "sent"; signature: string } | { step: "error"; message: string }>({ step: "idle" });

  const pay = async () => {
    if (!wallet) return;
    setState({ step: "sending" });
    const res = await fetch(`/api/pay/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ payer: wallet.address }) }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !body?.transaction) return setState({ step: "error", message: body?.error?.message ?? "Couldn't prepare the payment. Nothing was sent." });
    try {
      const { signature } = await signAndSendTransaction({ transaction: fromBase64(body.transaction), wallet, chain: "solana:mainnet" });
      setState({ step: "sent", signature: getBase58Decoder().decode(signature) });
    } catch {
      setState({ step: "error", message: "The wallet didn't send it. Check your wallet's activity before you try again." });
    }
  };

  if (!wallet)
    return (
      <button type="button" onClick={() => connectWallet({ walletChainType: "solana-only" })} className={`${BUTTON} bg-brand text-white`}>
        Pay with wallet
      </button>
    );
  if (state.step === "sent")
    return (
      <p role="status" className="w-full text-center text-sm">
        Sent. Confirming on Solana…{" "}
        <a href={`https://solscan.io/tx/${state.signature}`} target="_blank" rel="noopener noreferrer" className="underline">
          View on Solscan
        </a>
      </p>
    );
  if (state.step === "confirm" || state.step === "sending")
    return (
      <div className="w-full rounded-xl border border-line p-3 text-sm">
        <p>
          Pay {name} {amount} USDC from {shortAddress(wallet.address)}? Your wallet will ask you to approve it.
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={state.step === "sending"} onClick={() => void pay()} className={`${BUTTON} flex-1 bg-brand text-white disabled:opacity-60`}>
            {state.step === "sending" ? "Waiting for wallet…" : "Confirm and pay"}
          </button>
          <button type="button" disabled={state.step === "sending"} onClick={() => setState({ step: "idle" })} className={`${BUTTON} border border-line`}>
            Cancel
          </button>
        </div>
      </div>
    );
  return (
    <div className="flex w-full flex-col items-center gap-1">
      <button type="button" onClick={() => setState({ step: "confirm" })} className={`${BUTTON} bg-brand text-white`}>
        Pay with {wallet.standardWallet.name}
      </button>
      {state.step === "error" && (
        <p role="alert" className="text-center text-sm text-ink-2">
          {state.message}
        </p>
      )}
    </div>
  );
}

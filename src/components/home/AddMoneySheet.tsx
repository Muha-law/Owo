"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useFlags } from "@/components/layout/useFlags";
import { CopyButton } from "@/components/ui/CopyButton";
import { Sheet } from "@/components/ui/Sheet";
import { getJson } from "@/lib/getJson";

type Mode = "off" | "sandbox" | "live";

// Ways to get USDC today, as confirmed by the owner. Plain links only: no affiliate or tracking parameters.
const OPTIONS: { name: string; href?: string; steps: string[]; note?: string }[] = [
  {
    name: "Quidax",
    href: "https://quidax.io",
    steps: ["Fund your Quidax account with naira.", "Buy USDC.", "Withdraw USDC on the Solana network to your address."],
  },
  {
    name: "Busha",
    steps: ["Fund your Busha account with naira.", "Buy USDC.", "Withdraw USDC on the Solana network to your address."],
  },
  {
    name: "P2P on an exchange",
    steps: [
      "On an exchange with naira P2P, buy USDC from a seller by bank transfer.",
      "Pay only inside the exchange's P2P order, which holds the seller's USDC until you've paid.",
      "Withdraw USDC on the Solana network to your address.",
    ],
  },
  {
    name: "Card with MoonPay",
    href: "https://www.moonpay.com/buy",
    steps: ["Choose USDC on Solana.", "Paste your address and pay by card."],
    note: "Some Nigerian bank cards are declined for crypto purchases.",
  },
  {
    name: "Someone sends it",
    steps: ["Share your address or QR code.", "Ask them to send USDC on the Solana network."],
  },
];

function TestBadge() {
  return (
    <span className="rounded-chip bg-warn-bg px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-warn-ink">
      Test mode, no real money
    </span>
  );
}

/** Fonbnk: naira bank transfer → USDC on Solana to this wallet. Opens their page in a new tab (signed by our server). */
function PayWithNaira({ address, mode }: { address: string; mode: Exclude<Mode, "off"> }) {
  const [amount, setAmount] = useState("");
  const naira = Number(amount.replace(/[^\d]/g, ""));
  const href = `/api/onramp/fonbnk?address=${encodeURIComponent(address)}${naira > 0 ? `&amount=${naira}` : ""}`;
  return (
    <section aria-labelledby="naira-title" className="mt-4 rounded-card border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="naira-title" className="font-semibold">
          Pay with naira
        </h3>
        {mode === "sandbox" && <TestBadge />}
      </div>
      <p className="mt-1 text-sm text-muted">Bank transfer through Fonbnk. USDC arrives on Solana at your address.</p>
      <label className="mt-3 block text-sm font-medium" htmlFor="naira-amount">
        Amount in naira
      </label>
      <div className="mt-1 flex items-center gap-2 rounded-button border border-field px-3 focus-within:border-ink">
        <span aria-hidden="true" className="text-muted">
          ₦
        </span>
        <input
          id="naira-amount"
          inputMode="numeric"
          autoComplete="off"
          placeholder="20,000"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, "") ? Number(e.target.value.replace(/[^\d]/g, "")).toLocaleString("en-NG") : "")}
          className="h-11 min-w-0 flex-1 bg-transparent outline-none"
        />
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex min-h-11 flex-wrap items-center justify-center gap-2 rounded-button bg-ink px-4 py-2 text-sm font-semibold text-surface hover:bg-brand"
      >
        Continue to Fonbnk
        {mode === "sandbox" && <TestBadge />}
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <p className="mt-2 text-xs text-muted">
        {mode === "sandbox"
          ? "Test mode: Fonbnk's sandbox simulates the transfer. No real money moves and no real USDC arrives."
          : "Fonbnk checks your ID (BVN) and shows its fees before you pay."}
      </p>
    </section>
  );
}

export function AddMoneySheet({ address, open, onClose }: { address: string; open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("off");
  const flags = useFlags();
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getJson<{ mode: Mode }>("/api/onramp/fonbnk").then((r) => !cancelled && r && setMode(r.mode));
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <Sheet title="Add money" open={open} onClose={onClose}>
      <p className="mt-1 text-sm text-muted">Add USDC (digital dollars) on Solana to your wallet.</p>

      {mode !== "off" && <PayWithNaira address={address} mode={mode} />}

      <h3 className="mt-5 font-semibold">Your address</h3>
      <div className="mt-2 flex justify-center rounded-card border border-line p-4">
        <QRCodeSVG value={address} size={160} marginSize={0} title="QR code of your wallet address" />
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-button border border-line bg-bg p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-xs break-all">{address}</code>
        <CopyButton text={address} what="wallet address" />
      </div>
      <p role="note" className="mt-3 rounded-button border border-down/30 bg-down-soft px-3 py-3 text-sm font-medium text-down">
        Send USDC on the Solana network only. Money sent on another network can be lost.
      </p>

      <h3 className="mt-5 font-semibold">How to get USDC</h3>
      <ul className="mt-2 flex flex-col gap-2.5">
        {OPTIONS.map((o) => (
          <li key={o.name} className="rounded-card border border-line p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{o.name}</span>
              {o.href && (
                <a href={o.href} target="_blank" rel="noopener noreferrer" className="min-h-6 text-sm font-semibold text-brand hover:underline">
                  Open<span className="sr-only"> {o.name} (opens in a new tab)</span>
                </a>
              )}
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-2">
              {o.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            {o.note && <p className="mt-2 text-xs text-warn-ink">{o.note}</p>}
          </li>
        ))}
      </ul>
      {flags?.payday_enabled && (
        <Link href="/payday" onClick={onClose} className="mt-2.5 block rounded-card border border-line p-4 hover:border-ink">
          <span className="font-semibold">Get paid by link</span>
          <span className="mt-1 block text-sm text-ink-2">Send a payment link, get paid in USDC</span>
        </Link>
      )}
      <p className="mt-4 text-sm text-muted">
        Network fees are paid in SOL. Keep at least 0.01 SOL in your wallet: send it to the same address, on Solana.
      </p>
    </Sheet>
  );
}

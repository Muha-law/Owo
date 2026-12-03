"use client";

import { QRCodeSVG } from "qrcode.react";
import { CopyButton } from "@/components/ui/CopyButton";
import { Sheet } from "@/components/ui/Sheet";

export function AddMoneySheet({ address, open, onClose }: { address: string; open: boolean; onClose: () => void }) {
  return (
    <Sheet title="Add money" open={open} onClose={onClose}>
      <p className="mt-1 text-sm text-muted">Send USDC on Solana to this address.</p>

      <div className="mt-4 flex justify-center rounded-card border border-line p-4">
        <QRCodeSVG value={address} size={176} marginSize={0} title="QR code of your wallet address" />
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-button border border-line bg-bg p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-xs break-all">{address}</code>
        <CopyButton text={address} what="wallet address" />
      </div>

      <p role="note" className="mt-4 rounded-button bg-warn-bg px-3 py-3 text-sm text-warn-ink">
        Only send USDC on the Solana network. Other tokens or networks may be lost.
      </p>
      <p className="mt-3 text-sm text-muted">
        Buying $10 or more? You don&apos;t need any SOL. Just send USDC. Smaller trades need a little SOL for network
        fees, sent to the same address.
      </p>
      <p className="mt-2 text-sm text-muted">Paying with naira is coming soon.</p>
    </Sheet>
  );
}

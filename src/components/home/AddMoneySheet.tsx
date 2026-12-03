"use client";

import { useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CopyButton } from "@/components/ui/CopyButton";

/**
 * Native <dialog>: showModal() gives focus trapping, Escape to close and an inert background.
 * Bottom sheet on mobile, centred modal on desktop.
 */
export function AddMoneySheet({ address, open, onClose }: { address: string; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="add-money-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()} // click on the backdrop
      className="m-0 mt-auto w-full max-w-none rounded-t-card bg-surface p-0 text-ink backdrop:bg-ink/50 md:m-auto md:max-w-md md:rounded-card"
    >
      <div className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <h2 id="add-money-title" className="font-display text-xl font-extrabold">
            Add money
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-2 -mr-2 flex size-11 items-center justify-center rounded-button hover:bg-bg"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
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
        <p className="mt-3 text-sm text-muted">Paying with naira is coming soon.</p>
      </div>
    </dialog>
  );
}

"use client";

import { useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { inAppBrowser, isIos } from "@/lib/browser/inApp";
import { useUserAgent } from "./InAppBanner";

/** Shown when login worked but the wallet wasn't created: say so plainly, and let the user try again. */
export function WalletSetupFailed({ onRetry, onLogout }: { onRetry: () => Promise<void>; onLogout: () => void }) {
  const ua = useUserAgent();
  const app = inAppBrowser(ua);
  const [state, setState] = useState<"idle" | "trying" | "failed">("idle");
  const retry = () => {
    setState("trying");
    onRetry().catch((err: unknown) => {
      console.error("[auth] wallet setup retry failed:", err instanceof Error ? err.message : "error");
      setState("failed");
    });
  };
  return (
    <div className="fixed inset-x-0 top-0 z-50 p-3">
      <section role="alert" className="mx-auto max-w-md rounded-card border border-line bg-surface p-5 shadow-lg">
        <h2 className="font-semibold text-ink">We couldn&apos;t set up your wallet yet</h2>
        <p className="mt-2 text-sm text-ink-2">
          You&apos;re logged in, but your owó wallet didn&apos;t finish setting up. Your account is fine and no money is affected.
          {app
            ? ` ${app}'s built-in browser often blocks this. Open owó in ${isIos(ua) ? "Safari" : "Chrome"} instead.`
            : " Check your connection and try again."}
        </p>
        {state === "failed" && <p className="mt-2 text-sm text-ink-2">That didn&apos;t work either. Try again in a moment, or log out and back in.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={retry} disabled={state === "trying"} className="min-h-11 flex-1 rounded-button bg-brand px-4 font-semibold text-white disabled:opacity-60">
            {state === "trying" ? "Setting up…" : "Try again"}
          </button>
          {app && <CopyButton text={window.location.origin} what="owó link" />}
          <button type="button" onClick={onLogout} className="min-h-11 rounded-button border border-line px-4 font-semibold">
            Log out
          </button>
        </div>
      </section>
    </div>
  );
}

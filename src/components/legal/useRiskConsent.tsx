"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";

/** Wallets that accepted, as far as this page load knows, so moving between screens doesn't ask the server again. */
const known = new Set<string>();
const LINK = "font-semibold text-brand underline";

/**
 * The one-time "I understand the risks" box before a first buy, Earn deposit or payment link. Put `box` above the
 * button and keep the button disabled until `ok`. Ticking saves it for the account; it can't be pre-ticked.
 * shortcut: checked in the app only. The trade and Earn routes don't know the user; gate them too if they ever do.
 */
export function useRiskConsent(needed = true): { ok: boolean; box: React.ReactNode } {
  const { address, authenticated, getAccessToken } = useSession();
  const on = needed && authenticated && !!address;
  const [state, setState] = useState<"loading" | "ask" | "saving" | "failed" | "saved">("loading");

  useEffect(() => {
    if (!on || known.has(address!)) return;
    let live = true;
    void getAccessToken()
      .then((token) => fetch("/api/consent", { headers: { authorization: `Bearer ${token}` } }))
      .then(async (res) => res.ok && ((await res.json()) as { accepted: boolean }).accepted)
      .catch(() => false) // unknown: ask
      .then((accepted) => {
        if (accepted) known.add(address!);
        if (live) setState((s) => (s === "loading" ? (accepted ? "saved" : "ask") : s));
      });
    return () => {
      live = false;
    };
  }, [on, address, getAccessToken]);

  const save = async () => {
    setState("saving");
    const token = await getAccessToken().catch(() => null);
    const res = await fetch("/api/consent", { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    if (res?.ok) known.add(address!);
    setState(res?.ok ? "saved" : "failed");
  };

  const ok = !on || known.has(address!);
  if (ok || state === "loading") return { ok, box: null };
  return {
    ok,
    box: (
      <div className="rounded-button border border-line bg-surface px-3 py-2.5 text-sm">
        <label className="flex min-h-6 items-start gap-2.5">
          <input type="checkbox" checked={state === "saving"} disabled={state === "saving"} onChange={() => void save()} className="mt-0.5 size-5 shrink-0 accent-brand" />
          <span>I understand the risks and accept the terms.</span>
        </label>
        <p className="mt-1 pl-[30px] text-muted">
          Read the{" "}
          <a href="/risks" target="_blank" className={LINK}>
            risks<span className="sr-only"> (opens in a new tab)</span>
          </a>{" "}
          and{" "}
          <a href="/terms" target="_blank" className={LINK}>
            terms<span className="sr-only"> (opens in a new tab)</span>
          </a>
          . You&apos;re asked once.
        </p>
        {state === "failed" && (
          <p role="alert" className="mt-1 pl-[30px] text-down">
            Couldn&apos;t save that. Try again.
          </p>
        )}
      </div>
    ),
  };
}

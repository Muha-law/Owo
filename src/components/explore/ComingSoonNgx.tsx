"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";
import { UPCOMING_NGX } from "@/lib/assets/upcoming";

type RowState = "idle" | "saving" | "saved" | "error";

/** Nigerian stocks that aren't on Solana yet: names and "NGX" only, plus "Notify me" for logged-in users. */
export function ComingSoonNgx() {
  const session = useSession();
  const [state, setState] = useState<Record<string, RowState>>({});

  // Already asked? Shown as "You're on the list".
  useEffect(() => {
    if (!session.authenticated) return;
    let cancelled = false;
    void (async () => {
      const token = await session.getAccessToken();
      if (!token) return;
      const res = await fetch("/api/interest", { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
      if (!res?.ok || cancelled) return;
      const { assets } = (await res.json()) as { assets: string[] };
      setState((s) => ({ ...s, ...Object.fromEntries(assets.map((id) => [id, "saved" as const])) }));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per login, not per session object
  }, [session.authenticated]);

  const notify = async (id: string) => {
    setState((s) => ({ ...s, [id]: "saving" }));
    const token = await session.getAccessToken().catch(() => null);
    const res = token
      ? await fetch("/api/interest", {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ asset: id }),
        }).catch(() => null)
      : null;
    setState((s) => ({ ...s, [id]: res?.ok ? "saved" : "error" }));
  };

  return (
    <section aria-labelledby="ngx-soon" className="flex flex-col gap-3">
      <div>
        <h2 id="ngx-soon" className="font-display text-lg font-extrabold">
          Nigerian stocks · <span className="text-muted">Coming soon</span>
        </h2>
        <p className="mt-1 text-sm text-muted">Tokenized Nigerian stocks aren&apos;t on Solana yet. We&apos;ll add them as soon as they are.</p>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {UPCOMING_NGX.map((s) => {
          const st = state[s.id] ?? "idle";
          return (
            <li key={s.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.name}</p>
                <p className="text-xs text-muted">NGX</p>
              </div>
              {!session.authenticated ? (
                <Link href="/welcome" className="min-h-10 rounded-button border border-line px-4 py-2 text-sm font-semibold">
                  Notify me
                </Link>
              ) : st === "saved" ? (
                <span role="status" className="text-sm font-medium text-brand">
                  You&apos;re on the list
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void notify(s.id)}
                  disabled={st === "saving"}
                  aria-label={`Notify me when ${s.name} is available`}
                  className="min-h-10 rounded-button border border-line px-4 text-sm font-semibold disabled:opacity-60"
                >
                  {st === "saving" ? "Saving…" : st === "error" ? "Try again" : "Notify me"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

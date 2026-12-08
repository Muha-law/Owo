"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";
import { PageHeader } from "@/components/layout/PageHeader";

type Data = {
  stats: { total: Record<string, number>; last7: Record<string, number>; active7: number; active30: number };
  flags: Record<string, boolean>;
  notify: Record<string, number>;
  upcoming: { id: string; name: string }[];
};

const ROWS: [label: string, counter: string, usd?: boolean][] = [
  ["Sign-ups", "signups"],
  ["First deposits", "first_deposits"],
  ["Buys", "buys", true],
  ["Sells", "sells", true],
  ["Earn deposits", "earn_deposits", true],
  ["Payday links created", "payday_created"],
  ["Payday links paid", "payday_paid", true],
  ["Share cards generated", "share_cards"],
];
const usd = (n: number | undefined) => `$${(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function AdminView() {
  const session = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "denied" | "error" | "ok">("loading");
  const { getAccessToken } = session;

  const call = useCallback(
    async (init?: RequestInit) => {
      const token = await getAccessToken();
      return fetch("/api/admin/stats", { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
    },
    [getAccessToken]
  );

  useEffect(() => {
    if (!session.ready || !session.authenticated) return;
    call()
      .then(async (res) => {
        if (res.status === 404 || res.status === 401) return setState("denied");
        if (!res.ok) return setState("error");
        setData(await res.json());
        setState("ok");
      })
      .catch(() => setState("error"));
  }, [session.ready, session.authenticated, call]);

  const toggle = async (flag: string, on: boolean) => {
    const res = await call({ method: "POST", body: JSON.stringify({ flag, on }) }).catch(() => null);
    if (res?.ok && data) setData({ ...data, flags: (await res.json()).flags });
  };

  if (state === "denied" || (session.ready && !session.authenticated)) return <p className="py-20 text-center text-muted">Not found.</p>;
  if (state === "error") return <p className="py-20 text-center text-muted">Couldn&apos;t load stats. Try again.</p>;
  if (!data) return <span className="block h-64 animate-pulse rounded-card bg-line" aria-busy="true" role="status" aria-label="Loading" />;
  const { stats } = data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="owó" title="Admin" />

      <section aria-label="Feature toggles" className="max-w-[760px] rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold">Feature toggles</h2>
        {Object.entries(data.flags).map(([flag, on]) => (
          <label key={flag} className="flex min-h-11 items-center justify-between gap-4">
            <code className="font-mono text-[13px]">{flag}</code>
            <input type="checkbox" checked={on} onChange={(e) => void toggle(flag, e.target.checked)} className="h-5 w-5" />
          </label>
        ))}
        <p className="mt-2 text-xs text-muted">Takes effect on the next request, with no redeploy.</p>
      </section>

      <section aria-label="Stats" className="max-w-[760px] overflow-x-auto rounded-card border border-line bg-surface p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-2 font-medium">Event</th>
              <th className="py-2 text-right font-medium">Total</th>
              <th className="py-2 text-right font-medium">Last 7 days</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            <tr className="border-t border-line-soft">
              <td className="py-2 font-sans">Active wallets (30d / 7d)</td>
              <td className="py-2 text-right">{stats.active30}</td>
              <td className="py-2 text-right">{stats.active7}</td>
            </tr>
            {ROWS.map(([label, key, money]) => (
              <tr key={key} className="border-t border-line-soft">
                <td className="py-2 font-sans">{label}</td>
                <td className="py-2 text-right">
                  {stats.total[key] ?? 0}
                  {money && <span className="text-muted"> · {usd(stats.total[`${key}_usd`])}</span>}
                </td>
                <td className="py-2 text-right">
                  {stats.last7[key] ?? 0}
                  {money && <span className="text-muted"> · {usd(stats.last7[`${key}_usd`])}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">Active wallets: the Total column is the last 30 days. Approximate counts (HyperLogLog, about ±1%).</p>
      </section>

      <section aria-label="Notify me" className="max-w-[760px] rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold">Notify me taps</h2>
        <table className="w-full text-sm">
          <tbody className="font-mono">
            {data.upcoming.map((s) => (
              <tr key={s.id} className="border-t border-line-soft first:border-t-0">
                <td className="py-2 font-sans">{s.name}</td>
                <td className="py-2 text-right">{data.notify[s.id] ?? 0}</td>
                <td className="py-2 text-right text-muted">{stats.last7[`notify:${s.id}`] ?? 0} this week</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

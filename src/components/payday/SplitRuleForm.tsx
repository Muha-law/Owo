"use client";

import { useEffect, useState } from "react";
import type { CatalogRow } from "@/lib/assets/quotes";
import { getJson } from "@/lib/getJson";
import { CASH, EARN, MAX_LEGS, type SplitRule } from "@/lib/payday/split";

/** Names of a split's possible destinations by id: dollars, Earn and every asset on Explore. */
export function useDestinations(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({ [CASH]: "Keep as dollars", [EARN]: "Earn" });
  useEffect(() => {
    let live = true;
    void getJson<{ assets: CatalogRow[] }>("/api/assets").then(
      (res) => live && res && setNames((n) => ({ ...n, ...Object.fromEntries(res.assets.filter((a) => a.listed && a.kind !== "cash").map((a) => [a.id, a.name])) }))
    );
    return () => {
      live = false;
    };
  }, []);
  return names;
}

const FIELD = "min-h-11 rounded-[10px] border border-field bg-surface px-3";

/** Set once, used for every payment until changed: whole percents that must total 100. `save` returns a problem or null. */
export function SplitRuleForm({ rule, save }: { rule: SplitRule | null; save: (rule: SplitRule) => Promise<string | null> }) {
  const names = useDestinations();
  const [rows, setRows] = useState<{ to: string; pct: string }[] | null>(null); // null: not editing
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const total = rows?.reduce((s, r) => s + Number(r.pct), 0) ?? 0;
  const free = Object.keys(names).filter((id) => !rows?.some((r) => r.to === id));
  const nameOf = (id: string) => names[id] ?? id;

  if (!rows)
    return (
      <section aria-label="Your split" className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 text-sm">
        <div>
          <h2 className="font-semibold">Your split</h2>
          <p className="mt-1 text-ink-2">{rule ? rule.map((r) => `${r.pct}% ${nameOf(r.to)}`).join(" · ") : "Choose where each payment goes: dollars, Earn or any asset. You confirm every time."}</p>
        </div>
        <button
          type="button"
          onClick={() => setRows(rule?.map((r) => ({ to: r.to, pct: String(r.pct) })) ?? [{ to: CASH, pct: "100" }])}
          className="min-h-11 shrink-0 rounded-button border border-line px-3 font-semibold"
        >
          {rule ? "Change" : "Set it up"}
        </button>
      </section>
    );

  const change = (i: number, row: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (i === j ? { ...r, ...row } : r)));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await save(rows.map((r) => ({ to: r.to, pct: Number(r.pct) })));
    setBusy(false);
    setError(problem);
    if (!problem) setRows(null);
  };

  return (
    <form onSubmit={submit} aria-label="Your split" className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4 text-sm">
      <h2 className="font-semibold">Your split</h2>
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <select aria-label={`Destination ${i + 1}`} value={row.to} onChange={(e) => change(i, { to: e.target.value })} className={`${FIELD} min-w-0 flex-1`}>
            {[row.to, ...free].map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
          <input
            aria-label={`Percent for ${nameOf(row.to)}`}
            inputMode="numeric"
            value={row.pct}
            onChange={(e) => change(i, { pct: e.target.value.replace(/\D/g, "").slice(0, 3) })}
            className={`${FIELD} w-16 text-right`}
          />
          <span aria-hidden="true">%</span>
          <button
            type="button"
            aria-label={`Remove ${nameOf(row.to)}`}
            disabled={rows.length === 1}
            onClick={() => setRows(rows.filter((_, j) => j !== i))}
            className="size-11 shrink-0 rounded-button border border-line disabled:opacity-40"
          >
            ×
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={rows.length >= MAX_LEGS || !free.length}
          onClick={() => setRows([...rows, { to: free[0], pct: String(Math.max(0, 100 - total)) }])}
          className="min-h-11 font-semibold text-brand disabled:opacity-40"
        >
          Add another
        </button>
        <span role="status" className={total === 100 ? "text-brand" : "text-down"}>
          Total {total}%{total !== 100 && " (must be 100%)"}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-down">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || total !== 100 || rows.some((r) => !Number(r.pct))} className="min-h-11 flex-1 rounded-button bg-brand font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : "Save split"}
        </button>
        <button type="button" onClick={() => setRows(null)} className="min-h-11 rounded-button border border-line px-4 font-semibold">
          Cancel
        </button>
      </div>
    </form>
  );
}

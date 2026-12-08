"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthHold } from "@/components/auth/AuthHold";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { useRiskConsent } from "@/components/legal/useRiskConsent";
import { PageHeader } from "@/components/layout/PageHeader";
import { CopyButton } from "@/components/ui/CopyButton";
import { dollars, type OwnerRequest as Mine } from "@/lib/payday/request";
import { planSplit, type SplitRule } from "@/lib/payday/split";
import { SplitRuleForm } from "./SplitRuleForm";
import { usePayday } from "./usePayday";

const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const FIELD = "min-h-11 w-full rounded-[10px] border border-field bg-surface px-3";
const NAME_KEY = "owo:payday-name";
const linkOf = (id: string) => `${window.location.origin}/pay/${id}`;

/** Payday: make a payment link, see who paid (and the naira value when it landed). */
export function PaydayView() {
  const holding = useAuthRedirect();
  const { address } = useSession();
  const { data, setData, failed, reload, call } = usePayday(!holding);
  const list = data?.requests;

  /** Saves the split; returns the problem to show, or null. */
  const saveRule = async (rule: SplitRule): Promise<string | null> => {
    const res = await call("", { method: "PUT", body: JSON.stringify({ rule }) }).catch(() => null);
    if (!res?.ok) return (await res?.json().catch(() => null))?.error?.message ?? "Couldn't save your split. Try again.";
    setData((d) => d && { ...d, rule });
    return null;
  };

  if (holding)
    return (
      <AuthHold>
        <span className="block h-64 animate-pulse rounded-card bg-line" aria-hidden="true" />
      </AuthHold>
    );

  return (
    <div className="flex max-w-[640px] flex-col gap-6">
      <PageHeader eyebrow="Get paid in dollars" title="Payday" />
      {address && <CreateForm call={call} onCreated={(r) => (data ? setData({ ...data, requests: [r, ...data.requests] }) : void reload())} />}
      {data && <SplitRuleForm rule={data.rule} save={saveRule} />}
      <section aria-label="Your payment links" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Your links</h2>
        {failed && !list && <p className="text-sm text-muted">Couldn&apos;t load your links. Try again.</p>}
        {list?.length === 0 && <p className="text-sm text-muted">No links yet.</p>}
        {list?.map((r) => (
          <article key={r.id} className="rounded-card border border-line bg-surface p-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">
                ${dollars(r.cents)} for {r.description}
                {r.payer && <span className="block font-normal text-muted">from {r.payer}</span>}
              </p>
              <span className={`rounded-chip px-2 py-0.5 text-xs ${r.paid ? "bg-brand-soft text-brand-deep" : "bg-bg text-muted"}`}>{r.paid ? "Paid" : "Pending"}</span>
            </div>
            {r.paid && <SplitLink r={r} rule={data!.rule} />}
            {r.paid ? (
              <p className="mt-2 text-ink-2">
                Received ${dollars(Math.round(r.paid.usd * 100))}
                {r.paid.ngnPerUsd && <> · ≈ {ngn.format(r.paid.usd * r.paid.ngnPerUsd)} when it landed</>} · {date.format(r.paid.at)} ·{" "}
                <a href={`https://solscan.io/tx/${r.paid.signature}`} target="_blank" rel="noopener noreferrer" className="underline">
                  Solscan
                </a>
              </p>
            ) : (
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{linkOf(r.id)}</code>
                <CopyButton text={linkOf(r.id)} what="payment link" />
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}

/** "Apply your split" until every part of this payment has run. */
function SplitLink({ r, rule }: { r: Mine; rule: SplitRule | null }) {
  const applied = r.split?.rule ?? rule;
  const left = !applied || planSplit(r.paid!.usd, applied).some((l) => !l.skipped && !r.split?.legs[l.to]);
  return (
    <Link href={`/payday/${r.id}`} className={`mt-2 flex min-h-11 items-center justify-center rounded-button font-semibold ${left ? "bg-ink text-surface" : "border border-line"}`}>
      {left ? "Apply your split" : "View split"}
    </Link>
  );
}

function CreateForm({ call, onCreated }: { call: (path?: string, init?: RequestInit) => Promise<Response>; onCreated: (r: Mine) => void }) {
  const { getIdentityToken } = useSession();
  const consent = useRiskConsent();
  // Mounted only after sign-in loads (never on the server), so localStorage is there.
  const [form, setForm] = useState(() => ({ amount: "", description: "", name: localStorage.getItem(NAME_KEY) ?? "", payer: "" }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Mine | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // The server reads the receiving wallet from this token (signed by Privy), never from the form.
    const create = async (newToken: boolean) => {
      const idToken = await getIdentityToken(newToken);
      const res = await call("", {
        method: "POST",
        headers: idToken ? { "privy-id-token": idToken } : {},
        body: JSON.stringify({ ...form, payer: form.payer.trim() || undefined }),
      }).catch(() => null);
      return { res, body: res ? await res.json().catch(() => null) : null };
    };
    let { res, body } = await create(false);
    // The held token can be expired, or older than the wallet: once more with a new one (a refused call made no link).
    if (body?.error?.code === "wallet_unverified") ({ res, body } = await create(true));
    setBusy(false);
    if (!res?.ok || !body?.request) return setError(body?.error?.message ?? "Couldn't make the link. Try again.");
    localStorage.setItem(NAME_KEY, form.name.trim());
    setMade(body.request);
    onCreated(body.request);
    setForm((f) => ({ ...f, amount: "", description: "", payer: "" }));
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold">Request a payment</h2>
      <label className="flex flex-col gap-1 text-sm">
        Amount (USD)
        <input required inputMode="decimal" placeholder="25.00" value={form.amount} onChange={set("amount")} className={FIELD} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        What it&apos;s for
        <input required maxLength={80} placeholder="Logo design" value={form.description} onChange={set("description")} className={FIELD} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Your first name (shown on the link)
        <input required maxLength={30} autoComplete="given-name" value={form.name} onChange={set("name")} className={FIELD} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Who&apos;s paying (optional, not shown on the link)
        <input maxLength={40} value={form.payer} onChange={set("payer")} className={FIELD} />
      </label>
      <p className="text-xs text-muted">Anyone with the link sees your first name, the amount, what it&apos;s for and your wallet address, and a wallet&apos;s balance and history are public. They pay in USDC on Solana, straight to your wallet.</p>
      {error && (
        <p role="alert" className="text-sm text-ink-2">
          {error}
        </p>
      )}
      {consent.box}
      <button type="submit" disabled={busy || !consent.ok} className="min-h-11 rounded-button bg-brand font-semibold text-white disabled:opacity-60">
        {busy ? "Making link…" : "Make payment link"}
      </button>
      {made && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-bg p-3">
          <code className="min-w-0 flex-1 truncate font-mono text-xs">{linkOf(made.id)}</code>
          <CopyButton text={linkOf(made.id)} what="payment link" />
        </div>
      )}
    </form>
  );
}

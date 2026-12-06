import { sendPush } from "@/lib/alerts/push";
import { allSubs, removeSub } from "@/lib/alerts/store";
import { getNairaHistory } from "@/lib/coingecko/charts";
import { pushConfig } from "@/lib/config/env";
import { rpc } from "@/lib/solana/balances";
import { count, later } from "@/lib/stats/store";
import { checkPayment, dollars, type PayRequest, type PayTx } from "./request";
import { allRequests, claimPaid, getRequest, saveRequest } from "./store";

const SIGNATURES = 20;
const PENDING_DAYS = 30;
/** Transactions already read that didn't pay their request (spam carrying a public reference), so polls skip them. */
const rejected = new Set<string>();

/**
 * Transactions carrying the request's reference that pay it, oldest first. Reads every recent signature, not only
 * the oldest: anyone can send a junk transaction with the (public) reference, and it must not hide the real payment.
 */
export async function findPayments(r: PayRequest): Promise<{ signature: string; raw: bigint; blockTime: number | null }[]> {
  const sigs = await rpc<{ signature: string; err: unknown }[]>("getSignaturesForAddress", [r.reference, { limit: SIGNATURES, commitment: "confirmed" }]);
  const out = [];
  for (const s of sigs.filter((s) => !s.err && !rejected.has(s.signature)).reverse()) {
    const tx = await rpc<PayTx | null>("getTransaction", [s.signature, { encoding: "json", commitment: "confirmed", maxSupportedTransactionVersion: 0 }]);
    if (!tx) continue; // not visible yet at this commitment; next check
    const check = checkPayment(tx, r);
    if (check.ok) out.push({ signature: s.signature, raw: check.raw, blockTime: tx.blockTime });
    else rejected.add(s.signature);
  }
  return out;
}

/** Naira per dollar nearest to `ms`, from CoinGecko's USDC/NGN history. */
async function nairaAt(ms: number): Promise<number | null> {
  const points = await getNairaHistory(ms - 3_600_000);
  let best: [number, number] | null = null;
  for (const p of points) if (!best || Math.abs(p[0] - ms) < Math.abs(best[0] - ms)) best = p;
  return best?.[1] ?? null;
}

const ngn = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });

async function notify(r: PayRequest & { paid: NonNullable<PayRequest["paid"]> }) {
  if (!pushConfig()) return;
  const naira = r.paid.ngnPerUsd ? ` (≈ ₦${ngn.format(r.paid.usd * r.paid.ngnPerUsd)})` : "";
  const message = { title: "You got paid", body: `You got paid $${dollars(Math.round(r.paid.usd * 100))} for ${r.description}${naira}`, url: "/payday" };
  for (const s of (await allSubs()).filter((s) => s.user === r.user)) {
    if ((await sendPush(s, message)) === "gone") await removeSub(null, s.sub.endpoint);
  }
}

/** Checks the chain and marks the request paid (once: one notification and one stat, whoever checks first). */
export async function settle(r: PayRequest): Promise<PayRequest> {
  if (r.paid) return r;
  for (const p of await findPayments(r)) {
    const claim = await claimPaid(r.id, p.signature);
    if (claim === "used") continue;
    if (claim === "paid") return (await getRequest(r.id)) ?? r;
    const at = p.blockTime ? p.blockTime * 1000 : Date.now();
    const usd = Number(p.raw) / 1e6;
    const paid = { ...r, paid: { signature: p.signature, usd, at, ngnPerUsd: await nairaAt(at).catch(() => null) } };
    await saveRequest(paid);
    later(() => Promise.all([count("payday_paid", usd), notify(paid)]));
    return paid;
  }
  return r;
}

const lastCheck = new Map<string, number>();
/** For pages that poll: at most one chain check per request every 5 seconds (per server instance). */
export async function settleThrottled(r: PayRequest, now = Date.now()): Promise<PayRequest> {
  if (r.paid || now - (lastCheck.get(r.id) ?? 0) < 5_000) return r;
  if (lastCheck.size > 10_000) lastCheck.clear(); // bound memory
  lastCheck.set(r.id, now);
  return settle(r);
}

/** Every unpaid request from the last 30 days (the schedule), or one user's (opening Payday). Errors skip a request. */
export async function settlePending(user?: string, now = Date.now()): Promise<PayRequest[]> {
  const pending = (await allRequests()).filter((r) => !r.paid && (!user || r.user === user) && now - r.createdAt < PENDING_DAYS * 86_400_000);
  const settled = [];
  for (const r of pending) {
    const s = await settle(r).catch((err) => (console.error(`[payday] check failed: ${err instanceof Error ? err.message : "error"}`), r));
    if (s.paid) settled.push(s);
  }
  return settled;
}

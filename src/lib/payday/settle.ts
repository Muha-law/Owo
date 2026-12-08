import { sendPush } from "@/lib/alerts/push";
import { allSubs, removeSub } from "@/lib/alerts/store";
import { getNairaHistory } from "@/lib/coingecko/charts";
import { pushConfig } from "@/lib/config/env";
import { rpc } from "@/lib/solana/balances";
import { count, later } from "@/lib/stats/store";
import { checkPayment, dollars, type PayRequest, type PayTx } from "./request";
import { allRequests, claimPaid, getRequest, saveRequest } from "./store";

const PENDING_DAYS = 30;
const PAGE = 100;
/**
 * Per request, the last transaction read when none had paid it (spam carrying a public reference): the next check resumes there.
 * shortcut: in memory, so a new server instance reads from the link's creation again; store it in Redis if a link gets thousands of spam transactions.
 */
const scanned = new Map<string, { signature: string; blockTime: number }>();

/**
 * Transactions carrying the request's reference that pay it, oldest first. Reads every one back to the link's creation:
 * anyone can send junk transactions with the (public) reference, and they must not hide the real payment.
 */
export async function findPayments(r: PayRequest): Promise<{ signature: string; raw: bigint; blockTime: number | null }[]> {
  // Cheap check first: an unpaid link normally has no transactions, and pages poll this.
  const [newest] = await rpc<{ signature: string }[]>("getSignaturesForAddress", [r.reference, { limit: 1, commitment: "confirmed" }]);
  const last = scanned.get(r.id);
  if (!newest || newest.signature === last?.signature) return [];

  const since = Math.floor(last ? last.blockTime - 60 : r.createdAt / 1000 - 600); // slack for clock and block time drift
  const out = [];
  let paginationToken: string | null | undefined;
  for (;;) {
    const page = await rpc<{ data: PayTx[]; paginationToken?: string | null }>("getTransactionsForAddress", [
      r.reference,
      {
        transactionDetails: "full",
        encoding: "json",
        maxSupportedTransactionVersion: 1, // a lower cap makes the whole call fail on one newer transaction
        sortOrder: "asc",
        limit: PAGE,
        commitment: "confirmed",
        filters: { blockTime: { gte: since } },
        ...(paginationToken && { paginationToken }),
      },
    ]);
    for (const tx of page.data) {
      const check = checkPayment(tx, r);
      if (check.ok) out.push({ signature: tx.transaction.signatures[0], raw: check.raw, blockTime: tx.blockTime });
    }
    // Kept per page, so an interrupted long scan resumes. Only while nothing paid it: a payment must be found again if marking it paid fails.
    const end = page.data.at(-1);
    if (!out.length && end?.blockTime) {
      if (scanned.size > 10_000) scanned.clear(); // bound memory
      scanned.set(r.id, { signature: end.transaction.signatures[0], blockTime: end.blockTime });
    }
    paginationToken = page.paginationToken;
    if (!end || !paginationToken) return out;
  }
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
  const message = { title: "You got paid", body: `You got paid $${dollars(Math.round(r.paid.usd * 100))} for ${r.description}${naira}`, url: `/payday/${r.id}` };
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

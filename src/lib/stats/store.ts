import { createHash } from "node:crypto";
import { after } from "next/server";
import { inMemory, redis } from "@/lib/interest/store";

/**
 * Product stats in Upstash: counters only, never personal data. Users and wallets are kept as one-way hashes, only to
 * count each once (sign-ups, first deposits) and as HyperLogLog counts (active wallets). Totals live in `stats:total`,
 * per-day numbers in `stats:day:YYYY-MM-DD` (kept 40 days). In development without Redis, in memory.
 */
/** Runs a stats task after the response; outside a request (tests, scripts) right away. Stats never fail a request. */
export function later(task: () => Promise<unknown>) {
  const run = () => task().catch((err) => console.error("[stats] failed:", err instanceof Error ? err.message : typeof err));
  try {
    after(run);
  } catch {
    void run();
  }
}

export type Counter =
  | "signups"
  | "first_deposits"
  | "buys"
  | "sells"
  | "earn_deposits"
  | "payday_created"
  | "payday_paid"
  | "share_cards"
  | `notify:${string}`;
/** Counters that also add up a dollar amount (field `<counter>_usd`). */
export type UsdCounter = "buys" | "sells" | "earn_deposits" | "payday_paid";

const DAY_TTL = 40 * 86_400;
export const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const lastDays = (n: number, t = Date.now()) => Array.from({ length: n }, (_, i) => day(t - i * 86_400_000));
const hashOf = (kind: string, id: string) => createHash("sha256").update(`owo-stats:${kind}:${id}`).digest("hex").slice(0, 24);

// Dev-only stand-in for the few commands used here.
const mem = { hash: new Map<string, Map<string, number>>(), set: new Map<string, Set<string>>() };
const memHash = (k: string) => mem.hash.get(k) ?? mem.hash.set(k, new Map()).get(k)!;
const memSet = (k: string) => mem.set.get(k) ?? mem.set.set(k, new Set()).get(k)!;

async function incr(field: string, by: number, t: number) {
  const dk = `stats:day:${day(t)}`;
  if (inMemory()) {
    for (const k of ["stats:total", dk]) memHash(k).set(field, (memHash(k).get(field) ?? 0) + by);
    return;
  }
  const cmd = Number.isInteger(by) ? "HINCRBY" : "HINCRBYFLOAT";
  await Promise.all([redis([cmd, "stats:total", field, by]), redis([cmd, dk, field, by]), redis(["EXPIRE", dk, DAY_TTL])]);
}

/** Counts one event; with `usd`, also adds the dollar amount. */
export async function count(counter: Counter, usd?: number, t = Date.now()) {
  await incr(counter, 1, t);
  if (usd !== undefined && Number.isFinite(usd) && usd > 0) await incr(`${counter}_usd`, Math.round(usd * 100) / 100, t);
}

/** Counts `counter` only the first time this id is seen (a sign-up, a first deposit). True if it was new. */
export async function countOnce(counter: "signups" | "first_deposits", id: string, t = Date.now()): Promise<boolean> {
  const h = hashOf(counter, id);
  const added = inMemory() ? (memSet(`stats:seen:${counter}`).has(h) ? 0 : (memSet(`stats:seen:${counter}`).add(h), 1)) : await redis<number>(["SADD", `stats:seen:${counter}`, h]);
  if (added === 1) await incr(counter, 1, t);
  return added === 1;
}
export async function seenBefore(counter: "first_deposits", id: string): Promise<boolean> {
  const h = hashOf(counter, id);
  return inMemory() ? memSet(`stats:seen:${counter}`).has(h) : (await redis<number>(["SISMEMBER", `stats:seen:${counter}`, h])) === 1;
}

/** Marks a wallet active today (HyperLogLog: a count, the wallet itself isn't stored). */
export async function markActive(wallet: string, t = Date.now()) {
  const k = `stats:active:${day(t)}`;
  const h = hashOf("active", wallet);
  if (inMemory()) return void memSet(k).add(h);
  await Promise.all([redis(["PFADD", k, h]), redis(["EXPIRE", k, DAY_TTL])]);
}

export interface Stats {
  total: Record<string, number>;
  last7: Record<string, number>;
  active7: number;
  active30: number;
}

export async function readStats(t = Date.now()): Promise<Stats> {
  const days7 = lastDays(7, t);
  const activeKeys = (n: number) => lastDays(n, t).map((d) => `stats:active:${d}`);
  const toNumbers = (flat: string[] | Map<string, number>) => {
    if (flat instanceof Map) return Object.fromEntries(flat);
    const out: Record<string, number> = {};
    for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = Number(flat[i + 1]);
    return out;
  };
  const read = (k: string) => (inMemory() ? Promise.resolve(new Map(memHash(k))) : redis<string[]>(["HGETALL", k]));
  const unique = (keys: string[]) => (inMemory() ? Promise.resolve(new Set(keys.flatMap((k) => [...memSet(k)])).size) : redis<number>(["PFCOUNT", ...keys]));
  const [total, daily, active7, active30] = await Promise.all([read("stats:total"), Promise.all(days7.map((d) => read(`stats:day:${d}`))), unique(activeKeys(7)), unique(activeKeys(30))]);
  const last7: Record<string, number> = {};
  for (const d of daily.map(toNumbers)) for (const [k, v] of Object.entries(d)) last7[k] = Math.round(((last7[k] ?? 0) + v) * 100) / 100;
  return { total: toNumbers(total), last7, active7, active30 };
}

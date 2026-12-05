import { createHash, randomUUID } from "node:crypto";
import { inMemory, redis } from "@/lib/interest/store";
import type { Alert } from "./rules";

/**
 * Alerts and push subscriptions in the same Upstash Redis as "Notify me". Two hashes, so the scheduled check reads
 * everything in one command each: `alerts` (alert id → JSON) and `push` (endpoint hash → JSON). In development without
 * Redis, in memory.
 */
export interface StoredSub {
  user: string;
  sub: { endpoint: string; keys: { p256dh: string; auth: string } };
}

const mem = { alerts: new Map<string, string>(), push: new Map<string, string>() };
type Hash = keyof typeof mem;

async function hgetall(key: Hash): Promise<Map<string, string>> {
  if (inMemory()) return new Map(mem[key]);
  const flat = await redis<string[]>(["HGETALL", key]);
  const out = new Map<string, string>();
  for (let i = 0; i + 1 < flat.length; i += 2) out.set(flat[i], flat[i + 1]);
  return out;
}
async function hset(key: Hash, field: string, value: string) {
  if (inMemory()) mem[key].set(field, value);
  else await redis(["HSET", key, field, value]);
}
/** 1 if this call removed the field: a claim, so two overlapping runs never both send the same alert. */
async function hdel(key: Hash, field: string): Promise<number> {
  if (inMemory()) return mem[key].delete(field) ? 1 : 0;
  return redis<number>(["HDEL", key, field]);
}

const parse = <T>(v: string): T | null => {
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
};

export async function allAlerts(): Promise<Alert[]> {
  return [...(await hgetall("alerts")).values()].flatMap((v) => parse<Alert>(v) ?? []);
}
export const alertsOf = async (user: string) => (await allAlerts()).filter((a) => a.user === user).sort((a, b) => a.createdAt - b.createdAt);

/** Omit per variant (a plain Omit on the union would drop each variant's own fields). */
type Unsaved = Alert extends infer A ? (A extends Alert ? Omit<A, "id" | "createdAt"> : never) : never;

export async function addAlert(a: Unsaved): Promise<Alert> {
  const alert = { ...a, id: randomUUID(), createdAt: Date.now() } as Alert;
  await hset("alerts", alert.id, JSON.stringify(alert));
  return alert;
}
/** Deletes the user's own alert; false if it wasn't theirs or is gone. */
export async function deleteAlert(user: string, id: string): Promise<boolean> {
  const mine = (await alertsOf(user)).some((a) => a.id === id);
  return mine && (await hdel("alerts", id)) === 1;
}
export const claimAlert = (id: string) => hdel("alerts", id);

const subKey = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
export const saveSub = (s: StoredSub) => hset("push", subKey(s.sub.endpoint), JSON.stringify(s));
export async function removeSub(user: string | null, endpoint: string): Promise<void> {
  const k = subKey(endpoint);
  if (user !== null) {
    const cur = (await hgetall("push")).get(k);
    if (!cur || parse<StoredSub>(cur)?.user !== user) return; // only your own device
  }
  await hdel("push", k);
}
export async function allSubs(): Promise<StoredSub[]> {
  return [...(await hgetall("push")).values()].flatMap((v) => parse<StoredSub>(v) ?? []);
}

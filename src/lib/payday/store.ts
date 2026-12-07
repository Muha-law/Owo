import { randomBytes } from "node:crypto";
import { getAddressDecoder } from "@solana/kit";
import { inMemory, redis } from "@/lib/interest/store";
import type { PayRequest } from "./request";
import type { LegRecord, SplitRecord, SplitRule } from "./split";

/**
 * Payday in Upstash, one hash each: `pay:req` (id → request JSON), `pay:rules` (user → split rule) and `pay:legs`
 * (`id|` → the rule applied to that payment, `id|destination` → that leg's record). Claims make things happen once:
 * `pay:paid` (id → the signature that paid it), `pay:sigs` (signatures already used, so one transaction never pays two
 * requests) and each leg's field. In development without Redis, in memory.
 * shortcut: lists read the whole hash, fine for thousands of requests; index by user when it grows past that.
 */
const mem = new Map<string, Map<string, string>>();
const memHash = (key: string) => mem.get(key) ?? mem.set(key, new Map()).get(key)!;

const hget = async (key: string, field: string) => (inMemory() ? (memHash(key).get(field) ?? null) : redis<string | null>(["HGET", key, field]));
const hset = async (key: string, field: string, value: string) => void (inMemory() ? memHash(key).set(field, value) : await redis(["HSET", key, field, value]));
const hdel = async (key: string, field: string) => void (inMemory() ? memHash(key).delete(field) : await redis(["HDEL", key, field]));
/** Sets the field only if it's free; true if this call set it. */
async function hsetnx(key: string, field: string, value: string): Promise<boolean> {
  if (!inMemory()) return (await redis<number>(["HSETNX", key, field, value])) === 1;
  if (memHash(key).has(field)) return false;
  memHash(key).set(field, value);
  return true;
}
async function hgetall(key: string): Promise<[string, string][]> {
  if (inMemory()) return [...memHash(key)];
  const flat = await redis<string[]>(["HGETALL", key]);
  return flat.flatMap((field, i) => (i % 2 === 0 ? [[field, flat[i + 1]] as [string, string]] : []));
}

export const newId = () => randomBytes(12).toString("base64url");
export const newReference = () => getAddressDecoder().decode(randomBytes(32));

export const saveRequest = (r: PayRequest) => hset("pay:req", r.id, JSON.stringify(r));
export async function getRequest(id: string): Promise<PayRequest | null> {
  const v = await hget("pay:req", id);
  return v ? (JSON.parse(v) as PayRequest) : null;
}
export const allRequests = async () => (await hgetall("pay:req")).map(([, v]) => JSON.parse(v) as PayRequest);
export const requestsOf = async (user: string) => (await allRequests()).filter((r) => r.user === user).sort((a, b) => b.createdAt - a.createdAt);

/**
 * Claims `id` as paid by `signature`. "won": only this caller marks it paid and notifies. "used": that signature
 * already paid a request (try the next one). "paid": the request was already paid.
 * shortcut: a crash between the claim and saving the paid record leaves the request showing pending; a cleanup that
 * re-reads `pay:paid` would fix it.
 */
export async function claimPaid(id: string, signature: string): Promise<"won" | "used" | "paid"> {
  if ((await hget("pay:paid", id)) !== null) return "paid";
  const fresh = inMemory() ? await hsetnx("pay:sigs", signature, "1") : (await redis<number>(["SADD", "pay:sigs", signature])) === 1;
  if (!fresh) return "used";
  return (await hsetnx("pay:paid", id, signature)) ? "won" : "paid";
}

export async function getRule(user: string): Promise<SplitRule | null> {
  const v = await hget("pay:rules", user);
  return v ? (JSON.parse(v) as SplitRule) : null;
}
export const saveRule = (user: string, rule: SplitRule) => hset("pay:rules", user, JSON.stringify(rule));

/** Every payment's applied split, by request id. */
export async function allSplits(): Promise<Map<string, SplitRecord>> {
  const out = new Map<string, SplitRecord>();
  for (const [field, value] of await hgetall("pay:legs")) {
    const cut = field.indexOf("|");
    const id = field.slice(0, cut);
    const split = out.get(id) ?? { rule: [], legs: {} };
    if (cut === field.length - 1) split.rule = JSON.parse(value) as SplitRule;
    else split.legs[field.slice(cut + 1)] = JSON.parse(value) as LegRecord;
    out.set(id, split);
  }
  return out;
}

/** The rule already fixed for this payment (by its first leg), or null. */
export async function appliedRule(id: string): Promise<SplitRule | null> {
  const v = await hget("pay:legs", `${id}|`);
  return v ? (JSON.parse(v) as SplitRule) : null;
}

/**
 * Claims one leg just before it's signed, fixing `rule` for this payment. False if the leg ran before or another rule was fixed first.
 * shortcut: a leg whose tab closed after the claim stays "started" (locked, so never bought twice); reading the chain for it would settle it.
 */
export async function claimLeg(id: string, rule: SplitRule, to: string): Promise<boolean> {
  const wanted = JSON.stringify(rule);
  if (!(await hsetnx("pay:legs", `${id}|`, wanted)) && (await hget("pay:legs", `${id}|`)) !== wanted) return false;
  return hsetnx("pay:legs", `${id}|${to}`, JSON.stringify({ status: "started", signature: null, at: Date.now() } satisfies LegRecord));
}

/** Records how a claimed leg ended, or (null) frees one that was never signed. Only a "started" leg can change. */
export async function finishLeg(id: string, to: string, end: Pick<LegRecord, "status" | "signature"> | null): Promise<boolean> {
  const field = `${id}|${to}`;
  const current = await hget("pay:legs", field);
  if (!current || (JSON.parse(current) as LegRecord).status !== "started") return false;
  if (end) await hset("pay:legs", field, JSON.stringify({ ...end, at: Date.now() } satisfies LegRecord));
  else {
    await hdel("pay:legs", field);
    // Nothing was signed for this payment: the user may still change their split.
    if (!Object.keys((await allSplits()).get(id)?.legs ?? {}).length) await hdel("pay:legs", `${id}|`);
  }
  return true;
}

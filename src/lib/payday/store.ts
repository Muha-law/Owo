import { randomBytes } from "node:crypto";
import { getAddressDecoder } from "@solana/kit";
import { inMemory, redis } from "@/lib/interest/store";
import type { PayRequest } from "./request";

/**
 * Payment requests in Upstash: hash `pay:req` (id → JSON). Claims make "paid" happen once: `pay:paid` (id → the
 * signature that paid it, HSETNX) and `pay:sigs` (signatures already used, so one transaction never pays two requests).
 * shortcut: lists read the whole hash, fine for thousands of requests; index by user when it grows past that.
 */
const mem = { req: new Map<string, string>(), paid: new Map<string, string>(), sigs: new Set<string>() };

export const newId = () => randomBytes(12).toString("base64url");
export const newReference = () => getAddressDecoder().decode(randomBytes(32));

export async function saveRequest(r: PayRequest) {
  const v = JSON.stringify(r);
  if (inMemory()) mem.req.set(r.id, v);
  else await redis(["HSET", "pay:req", r.id, v]);
}

export async function getRequest(id: string): Promise<PayRequest | null> {
  const v = inMemory() ? mem.req.get(id) ?? null : await redis<string | null>(["HGET", "pay:req", id]);
  return v ? (JSON.parse(v) as PayRequest) : null;
}

export async function allRequests(): Promise<PayRequest[]> {
  if (inMemory()) return [...mem.req.values()].map((v) => JSON.parse(v) as PayRequest);
  const flat = await redis<string[]>(["HGETALL", "pay:req"]);
  return flat.filter((_, i) => i % 2 === 1).map((v) => JSON.parse(v) as PayRequest);
}

export const requestsOf = async (user: string) => (await allRequests()).filter((r) => r.user === user).sort((a, b) => b.createdAt - a.createdAt);

/**
 * Claims `id` as paid by `signature`. "won": only this caller marks it paid and notifies. "used": that signature
 * already paid a request (try the next one). "paid": the request was already paid.
 * shortcut: a crash between the claim and saving the paid record leaves the request showing pending; a cleanup that
 * re-reads `pay:paid` would fix it.
 */
export async function claimPaid(id: string, signature: string): Promise<"won" | "used" | "paid"> {
  if (inMemory()) {
    if (mem.paid.has(id)) return "paid";
    if (mem.sigs.has(signature)) return "used";
    mem.sigs.add(signature);
    mem.paid.set(id, signature);
    return "won";
  }
  if ((await redis<number>(["HEXISTS", "pay:paid", id])) === 1) return "paid";
  if ((await redis<number>(["SADD", "pay:sigs", signature])) === 0) return "used";
  return (await redis<number>(["HSETNX", "pay:paid", id, signature])) === 1 ? "won" : "paid";
}

import { z } from "zod";
import { USDC_MINT } from "@/lib/trade/config";
import type { SplitRecord } from "./split";

/**
 * Payday payment links: a request for USDC to the creator's wallet, paid through a Solana Pay transfer request
 * (spec: github.com/solana-foundation/solana-pay, typescript/packages/solana-pay/docs/src/SPEC.md, read 2026-12-06).
 */
export interface PayRequest {
  id: string;
  /** Privy user id of the creator: only for their list and push; never sent to the public page. */
  user: string;
  /** The creator's own wallet, from their Privy identity token. */
  wallet: string;
  /** First name shown on the public page, typed by the creator. */
  name: string;
  cents: number;
  description: string;
  /** Optional, for the creator's own list only. */
  payer?: string;
  /** Solana Pay reference: a random 32-byte key the payment transaction carries, found with getSignaturesForAddress. */
  reference: string;
  createdAt: number;
  paid?: { signature: string; usd: number; at: number; ngnPerUsd: number | null };
}

/** What anyone with the link may see. */
export type PublicRequest = Pick<PayRequest, "id" | "name" | "cents" | "description"> & { url: string; paid: boolean };

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}<>]*$/u, "No control characters or angle brackets");

export const MIN_CENTS = 100;
export const MAX_CENTS = 500_000; // $5,000

export const CreateRequest = z.object({
  /** Dollars as typed, up to 2 decimals: parsed to integer cents, never a float. */
  amount: z.string().regex(/^\d{1,4}(\.\d{1,2})?$/, "Enter an amount like 25 or 25.50"),
  description: text(80),
  name: text(30),
  payer: text(40).optional(),
});

export function toCents(amount: string): number {
  const [whole, frac = ""] = amount.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
/** "5.00": a plain decimal with a leading digit, as the spec requires (no exponent). */
export const dollars = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** USDC base units (6 decimals) for an amount in cents. */
export const rawOf = (cents: number) => BigInt(cents) * BigInt(10_000);

export const memoOf = (id: string) => `owo:${id}`;

/** The Solana Pay transfer request URL (shown as a QR, opened by wallet apps). */
export function payUrl(r: Pick<PayRequest, "id" | "wallet" | "cents" | "reference" | "name" | "description">): string {
  const q = [
    `amount=${dollars(r.cents)}`,
    `spl-token=${USDC_MINT}`,
    `reference=${r.reference}`,
    `label=${encodeURIComponent(r.name)}`,
    `message=${encodeURIComponent(r.description)}`,
    `memo=${encodeURIComponent(memoOf(r.id))}`,
  ];
  return `solana:${r.wallet}?${q.join("&")}`;
}

/** The creator's view: everything but their Privy id. */
export function toOwner(r: PayRequest, split?: SplitRecord) {
  const { user, ...rest } = r;
  void user;
  return { ...rest, url: payUrl(r), split };
}
export type OwnerRequest = ReturnType<typeof toOwner>;

export const toPublic = (r: PayRequest): PublicRequest => ({ id: r.id, name: r.name, cents: r.cents, description: r.description, url: payUrl(r), paid: !!r.paid });

/** getTransaction (encoding json) fields read here. */
export interface PayTx {
  blockTime: number | null;
  transaction: { signatures: string[] };
  meta: { err: unknown; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } | null;
}
interface Bal {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

const held = (rows: Bal[] | undefined, owner: string) =>
  (rows ?? []).filter((b) => b.owner === owner && b.mint === USDC_MINT).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), BigInt(0));

export type Check = { ok: true; raw: bigint } | { ok: false; reason: "failed" | "not_received" | "short" };

/**
 * Did this transaction pay the request? Reads the recipient's USDC balance before and after (any token account the
 * wallet owns), so a wrong mint or a wrong recipient shows as nothing received. Paying more than asked is fine.
 */
export function checkPayment(tx: PayTx, r: Pick<PayRequest, "wallet" | "cents">): Check {
  if (!tx.meta || tx.meta.err) return { ok: false, reason: "failed" };
  const raw = held(tx.meta.postTokenBalances, r.wallet) - held(tx.meta.preTokenBalances, r.wallet);
  if (raw <= BigInt(0)) return { ok: false, reason: "not_received" };
  return raw >= rawOf(r.cents) ? { ok: true, raw } : { ok: false, reason: "short" };
}

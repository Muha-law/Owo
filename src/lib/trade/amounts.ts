import { formatUsd } from "@/lib/format";
import { LAMPORTS, LAMPORTS_PER_SOL, TRADE_LIMITS } from "./config";

/**
 * "12.34" → 12340000n for 6 decimals, by string maths (Number("0.29") * 1e6 is 289999.99…).
 * Extra decimals are cut, not rounded. Null for anything that isn't a plain non-negative number.
 */
export function toRaw(value: string, decimals: number): bigint | null {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(value.trim());
  if (!m || (m[1] === "" && !m[2])) return null;
  const frac = (m[2] ?? "").slice(0, decimals).padEnd(decimals, "0");
  return BigInt((m[1] || "0") + frac);
}

/** Raw token units → UI amount; `multiplier` is Token-2022's scaled UI amount (xStocks pay dividends this way). */
export function fromRaw(raw: bigint | string, decimals: number, multiplier = 1): number {
  return (Number(raw) / 10 ** decimals) * multiplier;
}

/** Share of a raw balance; 100% is exactly the balance, so "Sell all" leaves no dust. */
export function percentOf(raw: bigint, percent: number): bigint {
  return (raw * BigInt(percent)) / BigInt(100);
}

/** Within this share of the whole holding, a typed sell amount sells everything, so no dust is left behind. */
export const SELL_ALL_TOLERANCE = 0.01;

/**
 * A typed sell amount in dollars → raw token units, in proportion to the holding (so Token-2022 multipliers need no
 * special case), never more than held. `usd` is what to check and show: the whole holding when it snaps to sell all.
 * Over the holding by more than the tolerance it stays as typed, so amountProblem says "You have $X available".
 */
export function sellRawForUsd(heldRaw: bigint, heldUsd: number, usd: number): { raw: bigint; usd: number; all: boolean } {
  if (!(usd > 0) || !(heldUsd > 0) || heldRaw <= BigInt(0)) return { raw: BigInt(0), usd, all: false };
  if (usd > heldUsd * (1 + SELL_ALL_TOLERANCE)) return { raw: heldRaw, usd, all: false };
  if (usd >= heldUsd * (1 - SELL_ALL_TOLERANCE)) return { raw: heldRaw, usd: heldUsd, all: true };
  return { raw: (heldRaw * BigInt(Math.floor((usd / heldUsd) * 1e6))) / BigInt(1_000_000), usd, all: false };
}

/**
 * Plain-words problem with the amount, or null when it's fine. `availableUsd` null means not loaded yet.
 * `sellAll` skips the minimum: a $0.50 buy is worth a little less after fees, and must still be sellable.
 */
export function amountProblem(usd: number, availableUsd: number | null, sellAll = false): string | null {
  if (!Number.isFinite(usd) || usd <= 0) return "Enter an amount.";
  if (usd < TRADE_LIMITS.minUsd && !sellAll) return `The minimum is ${formatUsd(TRADE_LIMITS.minUsd)}.`;
  if (usd > TRADE_LIMITS.maxUsd) return `During the beta the most per trade is ${formatUsd(TRADE_LIMITS.maxUsd)}.`;
  if (availableUsd !== null && usd > availableUsd + 1e-9) return `You have ${formatUsd(availableUsd)} available.`;
  return null;
}

export interface SolCost {
  signatureLamports: number;
  priorityLamports: number;
  /** One-time rent for the token account the trade creates; 0 when the wallet already has it. */
  rentLamports: number;
  /** Rent for accounts the transaction opens and closes again: needed up front, refunded in the same transaction. */
  transientLamports?: number;
}

/** What the trade itself costs in SOL (shown as the network fee). */
export const networkFeeLamports = (c: SolCost) => c.signatureLamports + c.priorityLamports + c.rentLamports;

/**
 * A built order's cost. Jupiter's rentFeeLamports is gross: with the wallet already holding the receiving account it
 * still reported 1,488,440 lamports on Nvidia buys, yet on chain only the fee was taken (5N97… buy, 3 Dec 2026), or
 * a temporary account was opened and closed again (Apple sell). So that rent is shown as refunded, not as a cost.
 * A new xStock account is 179 bytes, more than Jupiter's 165-byte estimate, hence the max.
 */
export function builtSolCost(jupiter: SolCost, needsAccount: boolean, accountRent: number): SolCost {
  if (needsAccount) return { ...jupiter, rentLamports: Math.max(jupiter.rentLamports, accountRent) };
  return { ...jupiter, rentLamports: 0, transientLamports: jupiter.rentLamports };
}

/** Cost before an order is built: Jupiter's quote has no fees until it knows the wallet. */
export function estimateSolCost(needsTokenAccount: boolean, rentLamports: number = LAMPORTS.xstockAccountRent): SolCost {
  return {
    signatureLamports: LAMPORTS.signature,
    priorityLamports: LAMPORTS.priorityEstimate,
    rentLamports: needsTokenAccount ? rentLamports : 0,
  };
}

/** The fee plus the balance a wallet must keep, or null when the wallet has enough SOL. `advise`: the least to tell them to have. */
export function solProblem(cost: SolCost, walletLamports: number, advise = 0): string | null {
  const needed = networkFeeLamports(cost) + (cost.transientLamports ?? 0) + LAMPORTS.walletReserve;
  if (walletLamports >= needed) return null;
  return `You need a little SOL for network fees (about ${formatSol(Math.max(needed, advise))} SOL). Add some on Add money.`;
}

/** Rounded up to 4 decimals so "about X SOL" is never too little. */
export function formatSol(lamports: number): string {
  const sol = Math.ceil((lamports / LAMPORTS_PER_SOL) * 1e4) / 1e4;
  return sol.toFixed(4);
}

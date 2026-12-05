import { LAMPORTS_PER_SOL } from "@/lib/trade/config";

/** Solana's base fee per signature; a sponsored transaction has two (the fee wallet and the user). */
export const SIGNATURE_LAMPORTS = 5_000;
/** Never ask for less than $0.01 (USDC raw units). */
export const MIN_REPAYMENT_RAW = BigInt(10_000);

/**
 * USDC (raw, 6 decimals) the user repays for SOL the fee wallet spends: lamports at the current SOL price plus 10%,
 * rounded up, at least $0.01. Null without a SOL price (then we don't sponsor).
 */
export function repaymentRaw(lamports: number, solUsd: number | null): bigint | null {
  if (!solUsd || !Number.isFinite(solUsd) || solUsd <= 0 || !Number.isSafeInteger(lamports) || lamports < 0) return null;
  const raw = BigInt(Math.ceil(((lamports / LAMPORTS_PER_SOL) * solUsd * 1.1) * 1e6));
  return raw > MIN_REPAYMENT_RAW ? raw : MIN_REPAYMENT_RAW;
}

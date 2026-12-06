import type { getCompiledTransactionMessageDecoder } from "@solana/kit";
import { LEND_PROGRAM } from "@/lib/earn/lend";
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/balances";
import { ATA_PROGRAM, COMPUTE_BUDGET_PROGRAM, SPL_TOKEN_PROGRAM } from "@/lib/withdraw/rules";

/** Jupiter's swap program (the one /build's swapInstruction calls). */
export const JUPITER_PROGRAM = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";

type CompiledMessage = ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>["decode"]>;

/** Never let one sponsored transaction cost the fee wallet more than 0.005 SOL. */
export const MAX_SPONSOR_LAMPORTS = 5_000_000;

/** Programs each sponsored transaction type may call. */
export const SPONSOR_PROGRAMS = {
  withdraw: new Set([COMPUTE_BUDGET_PROGRAM, ATA_PROGRAM, SPL_TOKEN_PROGRAM]),
  earn: new Set([COMPUTE_BUDGET_PROGRAM, ATA_PROGRAM, SPL_TOKEN_PROGRAM, LEND_PROGRAM]),
  // No System program: no SOL wrapping and no /submit tip, which the fee wallet would have to pay.
  swap: new Set([COMPUTE_BUDGET_PROGRAM, ATA_PROGRAM, SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM_ID, JUPITER_PROGRAM]),
} as const;
export type SponsorKind = keyof typeof SPONSOR_PROGRAMS;

const TRANSFER_CHECKED = 12;
const u64le = (d: { buffer: ArrayBufferLike; byteOffset: number }, at: number) => new DataView(d.buffer, d.byteOffset + at, 8).getBigUint64(0, true);

/**
 * Static checks on a sponsored transaction's message, before the fee wallet signs. Once it signs, every instruction
 * that lists it is authorised, so it may appear only as the fee payer (account 0) or as the payer (first account) of
 * an associated-token-account create. Its USDC account may appear only as the destination of exactly one USDC
 * TransferChecked: the user's repayment. Swaps use lookup tables: `lookups` are their addresses as read from the chain
 * (writable then read-only, the runtime's order), so accounts loaded from a table are checked like the rest.
 * Returns the repaid amount, or why the transaction is refused.
 */
export function checkSponsoredMessage(
  message: CompiledMessage,
  o: { feeWallet: string; feeAta: string; usdcMint: string; kind: SponsorKind; lookups?: readonly string[] }
): { repaidRaw: bigint } | string {
  if (message.version === 1) return "unexpected transaction version"; // we build version 0
  const statics = message.staticAccounts as readonly string[];
  if (statics[0] !== o.feeWallet) return "fee payer isn't the fee wallet";
  const usesTables = "addressTableLookups" in message && !!message.addressTableLookups?.length;
  if (usesTables && (o.kind !== "swap" || !o.lookups)) return "uses address lookup tables"; // only Jupiter swaps need them
  const keys = usesTables ? [...statics, ...o.lookups!] : statics;
  const allowed = SPONSOR_PROGRAMS[o.kind];
  let repaid: bigint | null = null;
  for (const ix of message.instructions) {
    const program = statics[ix.programAddressIndex]; // programs can't come from a lookup table
    if (!program || !allowed.has(program)) return "calls a program this transaction type doesn't use";
    if ((ix.accountIndices ?? []).some((i) => i >= keys.length)) return "an account couldn't be resolved"; // never check blind
    const accounts = (ix.accountIndices ?? []).map((i) => keys[i]);
    const data = ix.data ?? new Uint8Array();
    const isRepayment =
      program === SPL_TOKEN_PROGRAM && data[0] === TRANSFER_CHECKED && data.length === 10 && accounts[2] === o.feeAta && accounts[1] === o.usdcMint;
    if (isRepayment) {
      if (repaid !== null) return "more than one repayment";
      repaid = u64le(data, 1);
    }
    for (const [pos, a] of accounts.entries()) {
      if (a === o.feeWallet && !(program === ATA_PROGRAM && pos === 0)) return "uses the fee wallet beyond paying fees and rent";
      if (a === o.feeAta && !(isRepayment && pos === 2)) return "uses the fee wallet's USDC account beyond the repayment";
    }
  }
  if (repaid === null || repaid <= BigInt(0)) return "no USDC repayment to the fee wallet";
  return { repaidRaw: repaid };
}

/**
 * Checks the simulation of the user-signed transaction, in lamports. The fee wallet may lose at most what the user's
 * repayment was priced for (`quotedLamports`, bound to the message by the server's MAC) and at most 0.005 SOL; the
 * user's SOL may not go up (that is the rent-refund drain: we fund an account, it gets closed back to the user).
 */
export function judgeSimulation(s: {
  err: unknown;
  feeBefore: number;
  feeAfter: number;
  userBefore: number;
  userAfter: number;
  quotedLamports: number;
}): string | null {
  if (s.err) return "simulation fails";
  if (s.userAfter > s.userBefore) return "user's SOL would increase (rent refund)";
  const loss = s.feeBefore - s.feeAfter;
  if (loss > MAX_SPONSOR_LAMPORTS) return "fee wallet would spend more than 0.005 SOL";
  if (loss > s.quotedLamports) return "fee wallet would spend more than the user repays";
  return null;
}

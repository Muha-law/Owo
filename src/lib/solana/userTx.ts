import {
  address,
  appendTransactionMessageInstructions,
  blockhash as toBlockhash,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type AddressesByLookupTableAddress,
  type Instruction,
} from "@solana/kit";
import { rpc } from "@/lib/solana/balances";
import { simulationErrorKind, type WithdrawErrorKind } from "@/lib/withdraw/errors";
import { COMPUTE_BUDGET_PROGRAM } from "@/lib/withdraw/rules";

const SIMULATION_UNITS = 400_000;
/** Priority fee bounds, micro-lamports per compute unit. */
const PRIORITY_MIN = 100_000; // ≈ 2,000 lamports for a ~20k-unit transfer: lands when the network is busy
const PRIORITY_MAX = 2_000_000;

const u32 = (n: number) => new Uint8Array(new Uint32Array([n]).buffer);
const u64 = (n: bigint) => new Uint8Array(new BigUint64Array([n]).buffer);
// ComputeBudget instructions: 2 = SetComputeUnitLimit(u32), 3 = SetComputeUnitPrice(u64), little-endian.
const computeLimit = (units: number): Instruction => ({ programAddress: address(COMPUTE_BUDGET_PROGRAM), data: new Uint8Array([2, ...u32(units)]) });
const computePrice = (micro: bigint): Instruction => ({ programAddress: address(COMPUTE_BUDGET_PROGRAM), data: new Uint8Array([3, ...u64(micro)]) });

/** 75th percentile of recent fees paid on these accounts, within bounds. */
export function pickPriorityFee(recent: { prioritizationFee: number }[]): number {
  const fees = recent.map((f) => f.prioritizationFee).sort((a, b) => a - b);
  const p75 = fees.length ? fees[Math.floor(fees.length * 0.75)] : 0;
  return Math.min(PRIORITY_MAX, Math.max(PRIORITY_MIN, p75));
}

export type UserTx = { ok: true; transaction: string; lastValidBlockHeight: number; priorityLamports: number } | { ok: false; error: WithdrawErrorKind };

/**
 * An unsigned transaction paid by `feePayer`, for their wallet to sign: simulates first (most failures are caught
 * before the user is asked to sign), then sizes compute units with 20% headroom and adds a priority fee.
 * `priorityAccounts` are the writable accounts whose recent fees set the price. `tail` adds instructions that depend on
 * the priority fee (a sponsored transaction's repayment): simulated with 0, then built with the real fee.
 */
export async function buildUserTx(
  feePayer: string,
  instructions: Instruction[],
  priorityAccounts: string[],
  tag: string,
  tail: (priorityLamports: number) => Instruction[] = () => [],
  rpcUrl?: string,
  /** Lookup tables to compress with (a Jupiter swap needs them to fit). */
  lookupTables: AddressesByLookupTableAddress = {}
): Promise<UserTx> {
  const signer = createNoopSigner(address(feePayer));
  const blockhash = await rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }], rpcUrl);
  const compile = (units: number, micro: bigint, extra: Instruction[]) =>
    getBase64EncodedWireTransaction(
      compileTransaction(
        pipe(
          createTransactionMessage({ version: 0 }),
          (m) => setTransactionMessageFeePayerSigner(signer, m),
          (m) =>
            setTransactionMessageLifetimeUsingBlockhash(
              { blockhash: toBlockhash(blockhash.value.blockhash), lastValidBlockHeight: BigInt(blockhash.value.lastValidBlockHeight) },
              m
            ),
          (m) => appendTransactionMessageInstructions([computeLimit(units), computePrice(micro), ...instructions, ...extra], m),
          // Only with tables: every other transaction stays byte-identical to before.
          (m) => (Object.keys(lookupTables).length ? compressTransactionMessageUsingAddressLookupTables(m, lookupTables) : m)
        )
      )
    );

  const [simulation, recent] = await Promise.all([
    rpc<{ value: { err: unknown; logs: string[] | null; unitsConsumed?: number } }>("simulateTransaction", [
      compile(SIMULATION_UNITS, BigInt(PRIORITY_MIN), tail(0)),
      { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" },
    ], rpcUrl),
    rpc<{ prioritizationFee: number }[]>("getRecentPrioritizationFees", [priorityAccounts], rpcUrl),
  ]);
  if (simulation.value.err) {
    console.error(`[${tag}] simulation failed: ${JSON.stringify(simulation.value.err)}`);
    return { ok: false, error: simulationErrorKind(simulation.value.err, simulation.value.logs) };
  }
  const units = Math.ceil((simulation.value.unitsConsumed ?? 30_000) * 1.2) + 1_000;
  const micro = pickPriorityFee(recent);
  const priorityLamports = Math.ceil((units * micro) / 1_000_000);
  return {
    ok: true,
    transaction: compile(units, BigInt(micro), tail(priorityLamports)),
    lastValidBlockHeight: blockhash.value.lastValidBlockHeight,
    priorityLamports,
  };
}

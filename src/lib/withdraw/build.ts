import {
  address,
  appendTransactionMessageInstructions,
  blockhash as toBlockhash,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  isOffCurveAddress,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from "@solana/kit";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { rpc } from "@/lib/solana/balances";
import type { SolCost } from "@/lib/trade/amounts";
import { LAMPORTS, USDC_DECIMALS, USDC_MINT } from "@/lib/trade/config";
import { simulationErrorKind, type WithdrawErrorKind } from "./errors";
import { classifyRecipient, COMPUTE_BUDGET_PROGRAM, type AccountInfo, type Recipient } from "./rules";

export interface BuiltWithdraw {
  /** Unsigned transaction, base64 wire format; the user's wallet signs it. */
  transaction: string;
  lastValidBlockHeight: number;
  recipient: Exclude<Recipient, { kind: "invalid" }>;
  /** True when this transfer creates the recipient's USDC account (one-time rent, paid by the sender). */
  createsAccount: boolean;
  cost: SolCost;
  solUsd: number | null;
}

export type BuildResult = { ok: true; built: BuiltWithdraw } | { ok: false; error: WithdrawErrorKind };

const SIMULATION_UNITS = 200_000;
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

const getAccount = (a: string) =>
  rpc<{ value: AccountInfo | null }>("getAccountInfo", [a, { encoding: "jsonParsed", commitment: "confirmed" }]).then((r) => r.value);

/**
 * Builds (never signs or sends) a USDC transfer from `from`'s USDC account to `to`. Checks the recipient, the
 * balance and runs a simulation first, so most failures are caught before the user is asked to sign.
 */
export async function buildWithdraw(from: string, to: string, amount: bigint): Promise<BuildResult> {
  const sender = address(from);
  const mint = address(USDC_MINT);
  const [[sourceAta], toAccount, blockhash, solUsd] = await Promise.all([
    findAssociatedTokenPda({ owner: sender, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getAccount(to),
    rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }]),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null), // only for the fee in dollars
  ]);

  const recipient = classifyRecipient(to, toAccount, USDC_MINT, isOffCurveAddress(address(to)));
  if (recipient.kind === "invalid") return { ok: false, error: "invalid_recipient" };

  // Source: the sender's associated USDC account. A wallet can hold USDC elsewhere too; say so instead of "not enough".
  const source = await getAccount(sourceAta);
  const sourceRaw = BigInt((source?.data as { parsed?: { info?: { tokenAmount?: { amount?: string } } } })?.parsed?.info?.tokenAmount?.amount ?? "0");
  if (sourceRaw < amount) {
    const all = await rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[] }>(
      "getTokenAccountsByOwner",
      [from, { mint: USDC_MINT }, { encoding: "jsonParsed", commitment: "confirmed" }]
    );
    const total = all.value.reduce((s, a) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount), BigInt(0));
    return { ok: false, error: total >= amount ? "split_accounts" : "insufficient_funds" };
  }

  let destination: Address = address(to);
  let createsAccount = false;
  if (recipient.kind === "wallet") {
    [destination] = await findAssociatedTokenPda({ owner: address(to), mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
    createsAccount = (await getAccount(destination)) === null;
  }

  const signer = createNoopSigner(sender);
  const transfer: Instruction[] = [
    ...(createsAccount ? [getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: destination, owner: address(to), mint })] : []),
    getTransferCheckedInstruction({ source: sourceAta, mint, destination, authority: signer, amount, decimals: USDC_DECIMALS }),
  ];
  const compile = (units: number, micro: bigint) =>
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
          (m) => appendTransactionMessageInstructions([computeLimit(units), computePrice(micro), ...transfer], m)
        )
      )
    );

  const [simulation, recent] = await Promise.all([
    rpc<{ value: { err: unknown; logs: string[] | null; unitsConsumed?: number } }>("simulateTransaction", [
      compile(SIMULATION_UNITS, BigInt(PRIORITY_MIN)),
      { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" },
    ]),
    rpc<{ prioritizationFee: number }[]>("getRecentPrioritizationFees", [[sourceAta, destination]]),
  ]);
  if (simulation.value.err) {
    console.error(`[withdraw] simulation failed: ${JSON.stringify(simulation.value.err)}`);
    return { ok: false, error: simulationErrorKind(simulation.value.err, simulation.value.logs) };
  }
  // 20% headroom over what the simulation used.
  const units = Math.ceil((simulation.value.unitsConsumed ?? 30_000) * 1.2) + 1_000;
  const micro = pickPriorityFee(recent);
  return {
    ok: true,
    built: {
      transaction: compile(units, BigInt(micro)),
      lastValidBlockHeight: blockhash.value.lastValidBlockHeight,
      recipient,
      createsAccount,
      cost: {
        signatureLamports: LAMPORTS.signature,
        priorityLamports: Math.ceil((units * micro) / 1_000_000),
        rentLamports: createsAccount ? LAMPORTS.splAccountRent : 0,
      },
      solUsd,
    },
  };
}

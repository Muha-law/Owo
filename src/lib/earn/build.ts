import { address, createNoopSigner, type Instruction } from "@solana/kit";
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { rpc } from "@/lib/solana/balances";
import { buildUserTx } from "@/lib/solana/userTx";
import type { SolCost } from "@/lib/trade/amounts";
import { LAMPORTS, USDC_MINT } from "@/lib/trade/config";
import type { WithdrawErrorKind } from "@/lib/withdraw/errors";
import { earnInstructions, getEarnSummary, JL_USDC_MINT } from "./lend";

export type EarnAction = "deposit" | "withdraw" | "withdraw_all";

export interface BuiltEarn {
  /** Unsigned transaction, base64 wire format; the user's wallet signs it. */
  transaction: string;
  lastValidBlockHeight: number;
  /** USDC moving (deposit: in, withdraw: out), base units; for withdraw_all, the position's value now. */
  usdcRaw: string;
  /** True when this deposit creates the user's jlUSDC account (one-time rent). */
  createsAccount: boolean;
  cost: SolCost;
  solUsd: number | null;
}

export type EarnBuildResult = { ok: true; built: BuiltEarn } | { ok: false; error: WithdrawErrorKind };

const tokenAmount = async (account: string): Promise<bigint | null> => {
  const r = await rpc<{ value: { data: { parsed?: { info?: { tokenAmount?: { amount?: string } } } } } | null }>("getAccountInfo", [
    account,
    { encoding: "jsonParsed", commitment: "confirmed" },
  ]);
  return r.value ? BigInt(r.value.data.parsed?.info?.tokenAmount?.amount ?? "0") : null;
};

/**
 * Builds (never signs or sends) a Jupiter Lend USDC deposit or withdrawal for `from` to sign. Withdraw-all redeems
 * every jlUSDC share, so no dust is left behind (a USDC amount converts to shares with rounding).
 */
/** Jupiter Lend pays out at most the vault's withdrawable amount at a time; above it the withdrawal would fail. */
export const exceedsWithdrawable = (amount: bigint, withdrawableRaw: string | null) => withdrawableRaw !== null && amount > BigInt(withdrawableRaw);

export async function buildEarn(from: string, action: EarnAction, amount: bigint | null): Promise<EarnBuildResult> {
  const owner = address(from);
  const [[usdcAta], [jlAta], solUsd] = await Promise.all([
    findAssociatedTokenPda({ owner, mint: address(USDC_MINT), tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    findAssociatedTokenPda({ owner, mint: address(JL_USDC_MINT), tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null), // only for the fee in dollars
  ]);
  const [usdc, shares] = await Promise.all([tokenAmount(usdcAta), tokenAmount(jlAta)]);

  let usdcRaw: bigint;
  let instructions: Instruction[];
  if (action === "deposit") {
    if (!amount || (usdc ?? BigInt(0)) < amount) return { ok: false, error: "insufficient_funds" };
    usdcRaw = amount;
    instructions = await earnInstructions("deposit", from, amount);
  } else {
    const summary = await getEarnSummary(from);
    const assets = BigInt(summary.assetsRaw);
    if (!shares || assets === BigInt(0)) return { ok: false, error: "insufficient_funds" };
    if (exceedsWithdrawable(action === "withdraw_all" ? assets : (amount ?? BigInt(0)), summary.withdrawableRaw)) return { ok: false, error: "withdraw_limited" };
    if (action === "withdraw_all") {
      usdcRaw = assets;
      instructions = await earnInstructions("redeem", from, shares);
    } else {
      if (!amount || amount > assets) return { ok: false, error: "insufficient_funds" };
      usdcRaw = amount;
      instructions = await earnInstructions("withdraw", from, amount);
    }
  }

  // Lend's deposit needs the jlUSDC account to exist (simulation: custom error 3012, account not initialized).
  const createsAccount = action === "deposit" && shares === null;
  if (createsAccount) {
    const create = getCreateAssociatedTokenIdempotentInstruction({ payer: createNoopSigner(owner), ata: jlAta, owner, mint: address(JL_USDC_MINT) });
    instructions = [create, ...instructions];
  }
  const tx = await buildUserTx(from, instructions, [usdcAta, jlAta], "earn");
  if (!tx.ok) return tx;
  return {
    ok: true,
    built: {
      transaction: tx.transaction,
      lastValidBlockHeight: tx.lastValidBlockHeight,
      usdcRaw: usdcRaw.toString(),
      createsAccount,
      cost: {
        signatureLamports: LAMPORTS.signature,
        priorityLamports: tx.priorityLamports,
        rentLamports: createsAccount ? LAMPORTS.splAccountRent : 0,
      },
      solUsd,
    },
  };
}

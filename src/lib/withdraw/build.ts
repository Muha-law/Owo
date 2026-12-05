import { address, createNoopSigner, isOffCurveAddress, type Address, type Instruction } from "@solana/kit";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { rpc } from "@/lib/solana/balances";
import { buildUserTx } from "@/lib/solana/userTx";
import type { SolCost } from "@/lib/trade/amounts";
import { LAMPORTS, USDC_DECIMALS, USDC_MINT } from "@/lib/trade/config";
import type { WithdrawErrorKind } from "./errors";
import { classifyRecipient, type AccountInfo, type Recipient } from "./rules";

export { pickPriorityFee } from "@/lib/solana/userTx";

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

const getAccount = (a: string) =>
  rpc<{ value: AccountInfo | null }>("getAccountInfo", [a, { encoding: "jsonParsed", commitment: "confirmed" }]).then((r) => r.value);

/**
 * Builds (never signs or sends) a USDC transfer from `from`'s USDC account to `to`. Checks the recipient, the
 * balance and runs a simulation first, so most failures are caught before the user is asked to sign.
 */
export async function buildWithdraw(from: string, to: string, amount: bigint): Promise<BuildResult> {
  const sender = address(from);
  const mint = address(USDC_MINT);
  const [[sourceAta], toAccount, solUsd] = await Promise.all([
    findAssociatedTokenPda({ owner: sender, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getAccount(to),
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
  const tx = await buildUserTx(from, transfer, [sourceAta, destination], "withdraw");
  if (!tx.ok) return tx;
  return {
    ok: true,
    built: {
      transaction: tx.transaction,
      lastValidBlockHeight: tx.lastValidBlockHeight,
      recipient,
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

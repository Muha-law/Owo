import {
  address,
  createNoopSigner,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  partiallySignTransaction,
  type Instruction,
} from "@solana/kit";
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { rpc } from "@/lib/solana/balances";
import { buildUserTx } from "@/lib/solana/userTx";
import { USDC_DECIMALS, USDC_MINT } from "@/lib/trade/config";
import { sendWithdraw, type SendResult } from "@/lib/withdraw/send";
import { repaymentRaw, SIGNATURE_LAMPORTS } from "./price";
import { macMatches, macOf, sponsorSigner } from "./wallet";

/** Phase 1 hand test: $0.01 USDC to yourself, fee paid by owó's fee wallet, repaid in USDC in the same transaction. */
const TEST_AMOUNT_RAW = BigInt(10_000);

export type SponsorTestBuild =
  | { ok: true; transaction: string; mac: string; lastValidBlockHeight: number; repaymentRaw: string; feeLamports: number; feeWallet: string }
  | { ok: false; error: string };

export async function buildSponsorTest(from: string): Promise<SponsorTestBuild> {
  const sponsor = await sponsorSigner();
  if (!sponsor) return { ok: false, error: "Sponsoring isn't set up on this server." };
  const user = address(from);
  const mint = address(USDC_MINT);
  const [[userAta], [feeAta], solUsd] = await Promise.all([
    findAssociatedTokenPda({ owner: user, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    findAssociatedTokenPda({ owner: sponsor.address, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null),
  ]);
  if (repaymentRaw(0, solUsd) === null) return { ok: false, error: "No SOL price right now." };
  const feeAtaExists = (await rpc<{ value: unknown }>("getAccountInfo", [feeAta, { encoding: "base64", commitment: "confirmed" }])).value !== null;

  const userSigner = createNoopSigner(user);
  const feePayer = createNoopSigner(sponsor.address);
  const body: Instruction[] = [
    // The fee wallet's own USDC account, once: owó pays and owns it (only the fee wallet can close it).
    ...(feeAtaExists ? [] : [getCreateAssociatedTokenIdempotentInstruction({ payer: feePayer, ata: feeAta, owner: sponsor.address, mint })]),
    getTransferCheckedInstruction({ source: userAta, mint, destination: userAta, authority: userSigner, amount: TEST_AMOUNT_RAW, decimals: USDC_DECIMALS }),
  ];
  let repaid = BigInt(0);
  let feeLamports = 0;
  const repayment = (priorityLamports: number): Instruction[] => {
    feeLamports = 2 * SIGNATURE_LAMPORTS + priorityLamports;
    repaid = repaymentRaw(feeLamports, solUsd)!;
    return [getTransferCheckedInstruction({ source: userAta, mint, destination: feeAta, authority: userSigner, amount: repaid, decimals: USDC_DECIMALS })];
  };
  const tx = await buildUserTx(sponsor.address, body, [userAta, feeAta], "sponsor-test", repayment);
  if (!tx.ok) return { ok: false, error: `Simulation failed (${tx.error}).` };
  const message = getTransactionDecoder().decode(getBase64Encoder().encode(tx.transaction)).messageBytes;
  return {
    ok: true,
    transaction: tx.transaction,
    mac: macOf(new Uint8Array(message)),
    lastValidBlockHeight: tx.lastValidBlockHeight,
    repaymentRaw: repaid.toString(),
    feeLamports,
    feeWallet: sponsor.address,
  };
}

/**
 * Checks a user-signed sponsored transaction and returns why it's refused, or null. It must be the exact message this
 * server built (MAC), paid by the fee wallet, signed by `from`, and not yet signed by the fee wallet.
 */
export function checkSponsoredTx(base64: string, mac: string, from: string, feeWallet: string): string | null {
  try {
    const tx = getTransactionDecoder().decode(getBase64Encoder().encode(base64));
    const message = new Uint8Array(tx.messageBytes);
    if (!macMatches(message, mac)) return "not a transaction this server built";
    if (getCompiledTransactionMessageDecoder().decode(message).staticAccounts[0] !== feeWallet) return "fee payer isn't the fee wallet";
    const sigs = tx.signatures as Record<string, Uint8Array | null>;
    if (!sigs[from]) return "not signed by the user";
    if (sigs[feeWallet]) return "already signed by the fee wallet";
    return null;
  } catch {
    return "signedTransaction doesn't decode";
  }
}

export async function sendSponsorTest(signed: string, mac: string, from: string, lastValidBlockHeight: number): Promise<SendResult | { status: "rejected"; reason: string }> {
  const sponsor = await sponsorSigner();
  if (!sponsor) return { status: "rejected", reason: "not set up" };
  const reason = checkSponsoredTx(signed, mac, from, sponsor.address);
  if (reason) return { status: "rejected", reason };
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(signed));
  // Preflight in sendWithdraw verifies the user's signature too; a bad one is refused before it costs anything.
  const cosigned = await partiallySignTransaction([sponsor.keyPair], tx as Parameters<typeof partiallySignTransaction>[1]);
  return sendWithdraw(getBase64EncodedWireTransaction(cosigned), lastValidBlockHeight);
}

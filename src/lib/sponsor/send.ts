import {
  address,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  partiallySignTransaction,
} from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { rpc } from "@/lib/solana/balances";
import { checkSignedWithdraw, sendWithdraw, type SendResult } from "@/lib/withdraw/send";
import { macContext } from "./build";
import type { SponsorNetwork } from "./network";
import { takeSponsorSlot } from "./rateLimit";
import { checkSponsoredMessage, judgeSimulation } from "./verify";
import { macMatches, sponsorSigner } from "./wallet";

export type SponsorSendResult = SendResult | { status: "rejected"; reason: string };

/**
 * Checks a user-signed sponsored transaction, then co-signs and sends it. In order: it's the exact message this server
 * built for this quote (MAC); signed by the user and not yet by the fee wallet; the fee wallet appears only as fee
 * payer / rent payer and gets exactly one USDC repayment; the wallet is under 30 sponsored sends this hour; and a fresh
 * simulation of these exact bytes shows the fee wallet losing no more than quoted (≤ 0.005 SOL) and the user's SOL not
 * going up. Any failure is a rejection: never a silent resend as user-pays (the user already signed this one).
 */
export async function sendSponsored(
  net: SponsorNetwork,
  signed: string,
  p: { from: string; mac: string; quotedLamports: number; lastValidBlockHeight: number }
): Promise<SponsorSendResult> {
  const sponsor = await sponsorSigner();
  if (!sponsor) return { status: "rejected", reason: "not set up" };
  let tx;
  try {
    tx = getTransactionDecoder().decode(getBase64Encoder().encode(signed));
  } catch {
    return { status: "rejected", reason: "doesn't decode" };
  }
  const messageBytes = new Uint8Array(tx.messageBytes);
  if (!macMatches(messageBytes, macContext(net, p.quotedLamports), p.mac)) return { status: "rejected", reason: "not a transaction this server built" };
  const sigs = tx.signatures as Record<string, Uint8Array | null>;
  if (!sigs[p.from]) return { status: "rejected", reason: "not signed by the user" };
  if (sigs[sponsor.address]) return { status: "rejected", reason: "already signed by the fee wallet" };

  const [feeAta] = await findAssociatedTokenPda({ owner: sponsor.address, mint: address(net.usdcMint), tokenProgram: TOKEN_PROGRAM_ADDRESS });
  const message = getCompiledTransactionMessageDecoder().decode(messageBytes);
  const checked = checkSponsoredMessage(message, { feeWallet: sponsor.address, feeAta, usdcMint: net.usdcMint, kind: "withdraw" });
  if (typeof checked === "string") return { status: "rejected", reason: checked };
  if (!(await takeSponsorSlot(p.from))) return { status: "rejected", reason: "rate limited (30 sponsored sends an hour)" };

  type Lamports = { value: ({ lamports: number } | null)[] };
  const before = await rpc<Lamports>("getMultipleAccounts", [[sponsor.address, p.from], { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }], net.rpcUrl);
  const sim = await rpc<{ value: { err: unknown; accounts: ({ lamports: number } | null)[] | null } }>(
    "simulateTransaction",
    [signed, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed", accounts: { encoding: "base64", addresses: [sponsor.address, p.from] } }],
    net.rpcUrl
  );
  const problem = judgeSimulation({
    err: sim.value.err,
    feeBefore: before.value[0]?.lamports ?? 0,
    feeAfter: sim.value.accounts?.[0]?.lamports ?? 0,
    userBefore: before.value[1]?.lamports ?? 0,
    userAfter: sim.value.accounts?.[1]?.lamports ?? 0,
    quotedLamports: p.quotedLamports,
  });
  if (problem) return { status: "rejected", reason: problem };

  const cosigned = await partiallySignTransaction([sponsor.keyPair], tx as Parameters<typeof partiallySignTransaction>[1]);
  return sendWithdraw(getBase64EncodedWireTransaction(cosigned), p.lastValidBlockHeight, net.rpcUrl);
}

/** The fallback: a transaction the user pays SOL for, from `from`, calling only a withdraw's programs. */
export async function sendUserPays(net: SponsorNetwork, signed: string, from: string, lastValidBlockHeight: number): Promise<SponsorSendResult> {
  const reason = checkSignedWithdraw(signed, from);
  if (reason) return { status: "rejected", reason };
  return sendWithdraw(signed, lastValidBlockHeight, net.rpcUrl);
}

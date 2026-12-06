import {
  address,
  createNoopSigner,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getTransactionDecoder,
  signTransaction,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { rpc, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/lib/solana/balances";
import { buildUserTx } from "@/lib/solana/userTx";
import { USDC_DECIMALS } from "@/lib/trade/config";
import { sendWithdraw } from "@/lib/withdraw/send";
import type { SponsorNetwork } from "./network";
import { buildSponsoredSwap, type SwapRequest } from "./swap";
import { repaymentRaw, SIGNATURE_LAMPORTS } from "./price";
import type { SponsorKind } from "./verify";
import { macOf, sponsorSigner } from "./wallet";

/** A sponsored-fee test action: $0.01 to yourself, or a USDC withdraw to a wallet address. */
export type SponsorAction = { type: "self" } | { type: "withdraw"; to: string; amountRaw: bigint } | { type: "swap"; swap: Omit<SwapRequest, "taker"> };

export type SponsorBuild =
  | {
      ok: true;
      sponsored: boolean;
      network: SponsorNetwork["name"];
      privyChain: SponsorNetwork["privyChain"];
      transaction: string;
      lastValidBlockHeight: number;
      /** Sponsored only: the MAC and the lamports the repayment covers (sent back unchanged with the signed tx). */
      mac?: string;
      quotedLamports?: number;
      /** Sponsored only, USDC raw: network fee part, one-time account setup part, and their total (the repayment). */
      feeRaw?: string;
      setupRaw?: string;
      repaymentRaw?: string;
      feeWallet?: string;
      /** Sponsored swaps only, raw units: what goes in, the quoted output, and the least it can be after slippage. */
      swap?: { inAmount: string; outAmount: string; minOut: string };
    }
  | { ok: false; error: string };

const SELF_TEST_RAW = BigInt(10_000);
const TOKEN_ACCOUNT_BYTES = 165;

/** What the MAC binds besides the message: network, transaction type and the lamports the repayment was priced for. */
export const macContext = (net: SponsorNetwork, kind: SponsorKind, quotedLamports: number) => `${net.name}|${kind}|${quotedLamports}`;

async function accountOwner(net: SponsorNetwork, a: string): Promise<string | null> {
  const r = await rpc<{ value: { owner: string } | null }>("getAccountInfo", [a, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }], net.rpcUrl);
  return r.value?.owner ?? null;
}

async function usdcBalance(net: SponsorNetwork, ata: string): Promise<bigint | null> {
  const r = await rpc<{ value: { amount: string } }>("getTokenAccountBalance", [ata, { commitment: "confirmed" }], net.rpcUrl).catch(() => null);
  return r ? BigInt(r.value.amount) : null;
}

/** The fee wallet's own USDC account (repayments land there). Created once, paid by owó, signed by the fee wallet alone. */
export async function ensureFeeAta(net: SponsorNetwork, sponsor: KeyPairSigner, feeAta: Address): Promise<string | null> {
  if (await accountOwner(net, feeAta)) return null;
  const create = getCreateAssociatedTokenIdempotentInstruction({ payer: createNoopSigner(sponsor.address), ata: feeAta, owner: sponsor.address, mint: address(net.usdcMint) });
  const tx = await buildUserTx(sponsor.address, [create], [feeAta], "sponsor-setup", undefined, net.rpcUrl);
  if (!tx.ok) return `the fee wallet couldn't open its USDC account (${tx.error}); does it hold SOL on ${net.name}?`;
  const signed = await signTransaction([sponsor.keyPair], getTransactionDecoder().decode(getBase64Encoder().encode(tx.transaction)) as Parameters<typeof signTransaction>[1]);
  const sent = await sendWithdraw(getBase64EncodedWireTransaction(signed), tx.lastValidBlockHeight, net.rpcUrl);
  return sent.status === "success" ? null : `the fee wallet's USDC account setup is ${sent.status}`;
}

/**
 * Builds a USDC transfer on `net`. Sponsored: the fee wallet pays the fee and any new account's rent, and the last
 * instruction repays all of it in USDC (fee + rent at the SOL price + 10%). Not sponsored: today's flow, the user
 * pays SOL. The server picks the network; nothing here comes from the request except the action.
 */
export async function buildSponsorAction(net: SponsorNetwork, from: string, action: SponsorAction, sponsored: boolean): Promise<SponsorBuild> {
  const sponsor = sponsored ? await sponsorSigner() : null;
  if (sponsored && !sponsor) return { ok: false, error: "Sponsoring isn't set up on this server." };
  const user = address(from);
  const mint = address(net.usdcMint);
  if (action.type === "swap") {
    if (!sponsor) return { ok: false, error: "Unsponsored swaps use the normal trade path (/order + /execute)." };
    const [feeAta] = await findAssociatedTokenPda({ owner: sponsor.address, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
    const setupProblem = net.name === "mainnet" ? await ensureFeeAta(net, sponsor, feeAta) : null;
    if (setupProblem) return { ok: false, error: `Sponsoring unavailable: ${setupProblem}.` };
    return buildSponsoredSwap(net, sponsor.address, { ...action.swap, taker: from });
  }
  const [userAta] = await findAssociatedTokenPda({ owner: user, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  const balance = await usdcBalance(net, userAta);
  if (balance === null) return { ok: false, error: `This wallet has no USDC account on ${net.name}.` };

  let destination: Address = userAta;
  let amount = SELF_TEST_RAW;
  let createsAccount = false;
  let to: Address = user;
  if (action.type === "withdraw") {
    if (action.to === from) return { ok: false, error: "That's your own address." };
    const owner = await accountOwner(net, action.to);
    if (owner === TOKEN_PROGRAM_ID || owner === TOKEN_2022_PROGRAM_ID) return { ok: false, error: "Send to a wallet address, not a token account." };
    to = address(action.to);
    [destination] = await findAssociatedTokenPda({ owner: to, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
    createsAccount = (await accountOwner(net, destination)) === null;
    amount = action.amountRaw;
  }
  if (balance < amount) return { ok: false, error: "Not enough USDC." };

  const payer = createNoopSigner(sponsor ? sponsor.address : user);
  const authority = createNoopSigner(user);
  const body: Instruction[] = [
    ...(createsAccount ? [getCreateAssociatedTokenIdempotentInstruction({ payer, ata: destination, owner: to, mint })] : []),
    getTransferCheckedInstruction({ source: userAta, mint, destination, authority, amount, decimals: USDC_DECIMALS }),
  ];

  if (!sponsor) {
    const tx = await buildUserTx(from, body, [userAta, destination], "sponsor-fallback", undefined, net.rpcUrl);
    if (!tx.ok) return { ok: false, error: `Couldn't build it (${tx.error}).` };
    return { ok: true, sponsored: false, network: net.name, privyChain: net.privyChain, transaction: tx.transaction, lastValidBlockHeight: tx.lastValidBlockHeight };
  }

  const [[feeAta], solUsd, rent] = await Promise.all([
    findAssociatedTokenPda({ owner: sponsor.address, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null),
    createsAccount ? rpc<number>("getMinimumBalanceForRentExemption", [TOKEN_ACCOUNT_BYTES], net.rpcUrl) : 0,
  ]);
  if (repaymentRaw(0, solUsd) === null) return { ok: false, error: "No SOL price right now." };
  const setupProblem = await ensureFeeAta(net, sponsor, feeAta);
  if (setupProblem) return { ok: false, error: `Sponsoring unavailable: ${setupProblem}.` };

  let quoted = 0;
  let feeRaw = BigInt(0);
  let repaid = BigInt(0);
  // Last instruction, so a transaction that brings USDC in (an Earn withdraw) can repay from it.
  const repayment = (priorityLamports: number): Instruction[] => {
    const fee = 2 * SIGNATURE_LAMPORTS + priorityLamports;
    quoted = fee + rent;
    feeRaw = repaymentRaw(fee, solUsd)!;
    repaid = repaymentRaw(quoted, solUsd)!;
    if (repaid < feeRaw) repaid = feeRaw;
    return [getTransferCheckedInstruction({ source: userAta, mint, destination: feeAta, authority, amount: repaid, decimals: USDC_DECIMALS })];
  };
  const tx = await buildUserTx(sponsor.address, body, [userAta, destination, feeAta], "sponsor", repayment, net.rpcUrl);
  if (!tx.ok) return { ok: false, error: `Sponsoring unavailable: simulation failed (${tx.error}).` };
  // A withdraw of everything leaves nothing to repay with.
  if (amount + repaid > balance) return { ok: false, error: `Not enough USDC: keep $${(Number(repaid) / 1e6).toFixed(2)} for the network fee.` };
  const message = new Uint8Array(getTransactionDecoder().decode(getBase64Encoder().encode(tx.transaction)).messageBytes);
  return {
    ok: true,
    sponsored: true,
    network: net.name,
    privyChain: net.privyChain,
    transaction: tx.transaction,
    lastValidBlockHeight: tx.lastValidBlockHeight,
    mac: macOf(message, macContext(net, "withdraw", quoted)),
    quotedLamports: quoted,
    feeRaw: feeRaw.toString(),
    setupRaw: (repaid - feeRaw).toString(),
    repaymentRaw: repaid.toString(),
    feeWallet: sponsor.address,
  };
}

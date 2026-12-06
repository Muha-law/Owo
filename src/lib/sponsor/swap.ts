import { AccountRole, address, createNoopSigner, getBase64Encoder, getCompiledTransactionMessageDecoder, getTransactionDecoder, type Address, type AddressesByLookupTableAddress, type Instruction } from "@solana/kit";
import { findAssociatedTokenPda, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { buildSwap, type BuildInstruction } from "@/lib/jupiter/client";
import { rpc, TOKEN_2022_PROGRAM_ID } from "@/lib/solana/balances";
import { buildUserTx } from "@/lib/solana/userTx";
import { LAMPORTS, USDC_DECIMALS } from "@/lib/trade/config";
import { ATA_PROGRAM } from "@/lib/withdraw/rules";
import { macContext, type SponsorBuild } from "./build";
import type { SponsorNetwork } from "./network";
import { repaymentRaw, SIGNATURE_LAMPORTS } from "./price";
import { resolveLookups } from "./send";
import { checkSponsoredMessage } from "./verify";
import { macOf } from "./wallet";

/** Solana's limit for a whole transaction. */
const MAX_TX_BYTES = 1232;
/**
 * Budget for Jupiter's bare swap. On top of it: the fee wallet's signature and key (96), our compute limit and price
 * (~30), the repayment (fee wallet's USDC account 32 + ~20) and the ATA creates the payer adds. Checked after building.
 */
const SWAP_MAX_BYTES = 1000;

const toInstruction = (ix: BuildInstruction): Instruction => ({
  programAddress: address(ix.programId),
  accounts: ix.accounts.map((a) => ({
    address: address(a.pubkey),
    role: a.isSigner ? (a.isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER) : a.isWritable ? AccountRole.WRITABLE : AccountRole.READONLY,
  })),
  data: new Uint8Array(Buffer.from(ix.data, "base64")),
});

/** Rent the fee wallet pays for accounts Jupiter creates that don't exist yet: an xStock account (Token-2022) or USDC. */
export async function rentForCreates(setup: BuildInstruction[], feeWallet: string, rpcUrl: string): Promise<number> {
  const creates = setup.filter((ix) => ix.programId === ATA_PROGRAM && ix.accounts[0]?.pubkey === feeWallet);
  if (!creates.length) return 0;
  const r = await rpc<{ value: (object | null)[] }>(
    "getMultipleAccounts",
    [creates.map((ix) => ix.accounts[1].pubkey), { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }],
    rpcUrl
  );
  return creates.reduce(
    (sum, ix, i) => sum + (r.value[i] ? 0 : ix.accounts[5]?.pubkey === TOKEN_2022_PROGRAM_ID ? LAMPORTS.xstockAccountRent : LAMPORTS.splAccountRent),
    0
  );
}

export type SwapRequest = { inputMint: string; outputMint: string; amountRaw: bigint; slippageBps: number; taker: string; buy: boolean };

/**
 * A Jupiter swap (/build, Metis routing) with the fee wallet as payer: it pays the network fee and the rent for any new
 * token account, and the last instruction repays all of it from the user's USDC (on a sell, from the USDC the swap
 * just delivered). Mainnet only: Jupiter and xStocks don't exist on devnet. The send-time checks still apply in full.
 */
export async function buildSponsoredSwap(net: SponsorNetwork, feeWallet: Address, r: SwapRequest): Promise<SponsorBuild> {
  if (net.name !== "mainnet") return { ok: false, error: "Sponsored swaps need mainnet: Jupiter and xStocks aren't on devnet." };
  const usdc = address(net.usdcMint);
  const user = address(r.taker);
  const [[feeAta], [userUsdc], solUsd, built] = await Promise.all([
    findAssociatedTokenPda({ owner: feeWallet, mint: usdc, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    findAssociatedTokenPda({ owner: user, mint: usdc, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null),
    buildSwap({ inputMint: r.inputMint, outputMint: r.outputMint, amount: r.amountRaw.toString(), slippageBps: r.slippageBps, taker: r.taker, payer: feeWallet, maxBytes: SWAP_MAX_BYTES }),
  ]);
  if (repaymentRaw(0, solUsd) === null) return { ok: false, error: "Sponsoring unavailable: no SOL price right now." };
  const rent = await rentForCreates(built.setupInstructions, feeWallet, net.rpcUrl);

  let quoted = 0;
  let feeRaw = BigInt(0);
  let repaid = BigInt(0);
  const repayment = (priorityLamports: number): Instruction[] => {
    const fee = 2 * SIGNATURE_LAMPORTS + priorityLamports;
    quoted = fee + rent;
    feeRaw = repaymentRaw(fee, solUsd)!;
    repaid = repaymentRaw(quoted, solUsd)!;
    return [getTransferCheckedInstruction({ source: userUsdc, mint: usdc, destination: feeAta, authority: createNoopSigner(user), amount: repaid, decimals: USDC_DECIMALS })];
  };
  // Jupiter's own compute-price instruction is left out: buildUserTx sets the limit and price (two would be rejected).
  const body = [...built.setupInstructions, built.swapInstruction, ...(built.cleanupInstruction ? [built.cleanupInstruction] : []), ...built.otherInstructions].map(toInstruction);
  const tx = await buildUserTx(feeWallet, body, [userUsdc, feeAta], "sponsor-swap", repayment, net.rpcUrl, (built.addressesByLookupTableAddress ?? {}) as AddressesByLookupTableAddress);
  if (!tx.ok) return { ok: false, error: `Sponsoring unavailable: simulation failed (${tx.error}).` };
  if (Buffer.from(tx.transaction, "base64").length > MAX_TX_BYTES) return { ok: false, error: "Sponsoring unavailable: this route is too large to add the repayment." };

  if (r.buy) {
    const balance = await rpc<{ value: { amount: string } }>("getTokenAccountBalance", [userUsdc, { commitment: "confirmed" }], net.rpcUrl).then((b) => BigInt(b.value.amount), () => BigInt(0));
    if (r.amountRaw + repaid > balance) return { ok: false, error: `Not enough USDC: keep $${(Number(repaid) / 1e6).toFixed(2)} for the network fee.` };
  } else if (repaid >= BigInt(built.otherAmountThreshold)) return { ok: false, error: "This sale is too small to cover the network fee." };

  const message = new Uint8Array(getTransactionDecoder().decode(getBase64Encoder().encode(tx.transaction)).messageBytes);
  // The same static check the send runs, now, so a route that uses the fee wallet inside the swap (seen on sells
  // routed through Manifest) is refused before the user signs and falls back to the normal swap.
  const compiled = getCompiledTransactionMessageDecoder().decode(message);
  const lookups = await resolveLookups(compiled, net.rpcUrl);
  const checked = lookups ? checkSponsoredMessage(compiled, { feeWallet, feeAta, usdcMint: net.usdcMint, kind: "swap", lookups }) : "a lookup table couldn't be read";
  if (typeof checked === "string") return { ok: false, error: `Sponsoring unavailable: ${checked}.` };
  return {
    ok: true,
    sponsored: true,
    network: net.name,
    privyChain: net.privyChain,
    transaction: tx.transaction,
    lastValidBlockHeight: tx.lastValidBlockHeight,
    mac: macOf(message, macContext(net, "swap", quoted)),
    quotedLamports: quoted,
    feeRaw: feeRaw.toString(),
    setupRaw: (repaid - feeRaw).toString(),
    repaymentRaw: repaid.toString(),
    feeWallet,
    swap: { inAmount: built.inAmount, outAmount: built.outAmount, minOut: built.otherAmountThreshold },
  };
}

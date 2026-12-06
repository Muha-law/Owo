import { afterEach, describe, expect, it, vi } from "vitest";
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createNoopSigner,
  createTransactionMessage,
  generateKeyPairSigner,
  getAddressEncoder,
  getCompiledTransactionMessageDecoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import { getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction } from "@solana-program/token";
import { LEND_PROGRAM } from "@/lib/earn/lend";
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/balances";
import { macContext } from "@/lib/sponsor/build";
import { sponsorNetwork } from "@/lib/sponsor/network";
import { repaymentRaw } from "@/lib/sponsor/price";
import { SPONSORED_PER_HOUR, takeSponsorSlot } from "@/lib/sponsor/rateLimit";
import { resolveLookups } from "@/lib/sponsor/send";
import { checkSponsoredMessage, JUPITER_PROGRAM, judgeSimulation } from "@/lib/sponsor/verify";
import { macMatches, macOf } from "@/lib/sponsor/wallet";

// Fresh random addresses (no funds); the mints are Circle's devnet and mainnet USDC.
const fresh = async (): Promise<Address> => (await generateKeyPairSigner()).address;
const [FEE, FEE_ATA, USER, USER_ATA, DEST, DEST_ATA, TABLE, POOL] = await Promise.all([fresh(), fresh(), fresh(), fresh(), fresh(), fresh(), fresh(), fresh()]);
const MINT: Address = address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
const OTHER_MINT: Address = address("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const opts = { feeWallet: FEE, feeAta: FEE_ATA, usdcMint: MINT, kind: "withdraw" as const };

const fee = createNoopSigner(FEE);
const user = createNoopSigner(USER);
const send = (amount = BigInt(100_000)) => getTransferCheckedInstruction({ source: USER_ATA, mint: MINT, destination: DEST_ATA, authority: user, amount, decimals: 6 });
const repay = (amount = BigInt(10_000), mint = MINT) => getTransferCheckedInstruction({ source: USER_ATA, mint, destination: FEE_ATA, authority: user, amount, decimals: 6 });
const createDest = getCreateAssociatedTokenIdempotentInstruction({ payer: fee, ata: DEST_ATA, owner: DEST, mint: MINT });

/** `table`: a lookup table's addresses; the message loads any of them it can from the table. */
function message(instructions: Instruction[], payer = FEE, table: Address[] = []) {
  const tx = compileTransaction(
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(createNoopSigner(payer), m),
      (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash("11111111111111111111111111111111"), lastValidBlockHeight: BigInt(1) }, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
      (m) => compressTransactionMessageUsingAddressLookupTables(m, table.length ? { [TABLE]: table } : {})
    )
  );
  return { bytes: new Uint8Array(tx.messageBytes), compiled: getCompiledTransactionMessageDecoder().decode(tx.messageBytes) };
}

describe("repaymentRaw", () => {
  it("charges the SOL spent at the SOL price plus 10%, rounded up, at least $0.01", () => {
    expect(repaymentRaw(10_806, 56.66)).toBe(BigInt(10_000)); // ≈ $0.00067: the $0.01 floor
    expect(repaymentRaw(1_559_560, 56.66)).toBe(BigInt(97_202)); // new xStock account ≈ $0.0884 → +10%
    expect(repaymentRaw(10_000, null)).toBeNull();
    expect(repaymentRaw(-1, 56.66)).toBeNull();
  });
});

describe("sponsorNetwork", () => {
  const secret = { SPONSOR_SECRET_KEY: "x" };
  it("is chosen by the server, devnet or mainnet, and always off in production or without a key", () => {
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "devnet", NODE_ENV: "development" })?.usdcMint).toBe("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "devnet", NODE_ENV: "development" })?.privyChain).toBe("solana:devnet");
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "devnet", NODE_ENV: "production" })).toBeNull();
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "mainnet", NODE_ENV: "production" })).toBeNull();
    expect(sponsorNetwork({ SPONSOR_NETWORK: "devnet", NODE_ENV: "development" })).toBeNull();
    expect(sponsorNetwork({ ...secret, NODE_ENV: "development" })).toBeNull();
  });
  it("keeps sponsored swaps off unless SPONSOR_SWAPS=on", () => {
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "devnet", NODE_ENV: "development" })?.swaps).toBe(false);
    expect(sponsorNetwork({ ...secret, SPONSOR_NETWORK: "devnet", NODE_ENV: "development", SPONSOR_SWAPS: "on" })?.swaps).toBe(true);
  });
});

describe("sponsor MAC", () => {
  it("only matches the same message and the same quote", () => {
    const { bytes } = message([send(), repay()]);
    const mac = macOf(bytes, "devnet|withdraw|10806");
    expect(macMatches(bytes, "devnet|withdraw|10806", mac)).toBe(true);
    expect(macMatches(bytes, "devnet|withdraw|99999", mac)).toBe(false); // quote raised after the fact
    expect(macMatches(bytes, "mainnet|withdraw|10806", mac)).toBe(false); // other network
    expect(macMatches(message([send(), repay(BigInt(1))]).bytes, "devnet|withdraw|10806", mac)).toBe(false); // repayment lowered
    expect(macMatches(bytes, "devnet|withdraw|10806", "short")).toBe(false);
  });
  it("binds the transaction type, so a withdraw's MAC doesn't pass as a swap", () => {
    const net = { name: "mainnet" as const, rpcUrl: "", usdcMint: "", privyChain: "solana:mainnet" as const, swaps: true };
    const { bytes } = message([send(), repay()]);
    const mac = macOf(bytes, macContext(net, "withdraw", 10_806));
    expect(macMatches(bytes, macContext(net, "withdraw", 10_806), mac)).toBe(true);
    expect(macMatches(bytes, macContext(net, "swap", 10_806), mac)).toBe(false);
  });
});

describe("checkSponsoredMessage", () => {
  it("accepts a transfer, a new account the fee wallet pays rent for, and one USDC repayment", () => {
    expect(checkSponsoredMessage(message([createDest, send(), repay(BigInt(97_202))]).compiled, opts)).toEqual({ repaidRaw: BigInt(97_202) });
  });
  it("refuses another fee payer", () => {
    expect(checkSponsoredMessage(message([send(), repay()], USER).compiled, opts)).toBe("fee payer isn't the fee wallet");
  });
  it("refuses a SOL transfer out of the fee wallet", () => {
    const drain = getTransferSolInstruction({ source: fee, destination: USER, amount: BigInt(1_000_000) });
    expect(checkSponsoredMessage(message([send(), drain, repay()]).compiled, opts)).toBe("calls a program this transaction type doesn't use");
  });
  it("refuses any token instruction that uses the fee wallet or its USDC account", () => {
    const outOfFeeAta = getTransferCheckedInstruction({ source: FEE_ATA, mint: MINT, destination: USER_ATA, authority: fee, amount: BigInt(5), decimals: 6 });
    expect(checkSponsoredMessage(message([send(), outOfFeeAta, repay()]).compiled, opts)).toBe("uses the fee wallet's USDC account beyond the repayment");
    const feeAsAuthority = getTransferCheckedInstruction({ source: USER_ATA, mint: MINT, destination: DEST_ATA, authority: fee, amount: BigInt(5), decimals: 6 });
    expect(checkSponsoredMessage(message([send(), feeAsAuthority, repay()]).compiled, opts)).toBe("uses the fee wallet beyond paying fees and rent");
    const feeAsOwner = getCreateAssociatedTokenIdempotentInstruction({ payer: user, ata: DEST_ATA, owner: FEE, mint: MINT });
    expect(checkSponsoredMessage(message([feeAsOwner, send(), repay()]).compiled, opts)).toBe("uses the fee wallet beyond paying fees and rent");
  });
  it("needs exactly one repayment, in USDC, to the fee wallet", () => {
    expect(checkSponsoredMessage(message([send()]).compiled, opts)).toBe("no USDC repayment to the fee wallet");
    expect(checkSponsoredMessage(message([send(), repay(), repay()]).compiled, opts)).toBe("more than one repayment");
    expect(checkSponsoredMessage(message([send(), repay(BigInt(10_000), OTHER_MINT)]).compiled, opts)).toBe(
      "uses the fee wallet's USDC account beyond the repayment"
    );
    expect(checkSponsoredMessage(message([send(), repay(BigInt(0))]).compiled, opts)).toBe("no USDC repayment to the fee wallet");
  });
  it("lets Earn call Jupiter Lend but not a withdraw", () => {
    const lend: Instruction = { programAddress: address(LEND_PROGRAM), accounts: [{ address: USER, role: 3 }], data: new Uint8Array([1]) };
    const m = message([lend, repay()]).compiled;
    expect(checkSponsoredMessage(m, { ...opts, kind: "earn" })).toEqual({ repaidRaw: BigInt(10_000) });
    expect(checkSponsoredMessage(m, opts)).toBe("calls a program this transaction type doesn't use");
  });
});

describe("checkSponsoredMessage on swaps (lookup tables)", () => {
  const swapOpts = { ...opts, kind: "swap" as const };
  // A stand-in Jupiter swap: the user signs, a pool account and the user's accounts come from the lookup table.
  const jupiter = (extra: { address: Address; role: number }[] = []): Instruction => ({
    programAddress: address(JUPITER_PROGRAM),
    accounts: [{ address: USER, role: 2 }, { address: USER_ATA, role: 1 }, { address: POOL, role: 1 }, ...extra],
    data: new Uint8Array([187]),
  });
  const createXstock = getCreateAssociatedTokenIdempotentInstruction({ payer: fee, ata: DEST_ATA, owner: USER, mint: MINT, tokenProgram: address(TOKEN_2022_PROGRAM_ID) });
  /** What the send reads from the chain: the table's addresses at the message's indexes, writable then read-only. */
  const lookupsOf = (m: ReturnType<typeof message>["compiled"], table: Address[]) =>
    "addressTableLookups" in m ? (m.addressTableLookups ?? []).flatMap((t) => [...t.writableIndexes, ...t.readonlyIndexes]).map((i) => table[i]) : [];

  it("accepts a Jupiter swap that loads accounts from a table, with the fee wallet only paying rent", () => {
    const table = [POOL, DEST_ATA];
    const m = message([createXstock, jupiter(), repay()], FEE, table).compiled;
    const lookups = lookupsOf(m, table);
    expect(lookups.length).toBeGreaterThan(0); // really uses the table
    expect(checkSponsoredMessage(m, { ...swapOpts, lookups })).toEqual({ repaidRaw: BigInt(10_000) });
  });
  it("refuses the fee wallet's USDC account hidden in a lookup table and used by the swap", () => {
    const table = [POOL, FEE_ATA];
    const m = message([jupiter([{ address: FEE_ATA, role: 1 }]), repay()], FEE, table).compiled;
    const lookups = lookupsOf(m, table);
    expect(lookups).toContain(FEE_ATA); // hidden in the table, not a static key
    expect(checkSponsoredMessage(m, { ...swapOpts, lookups })).toBe("uses the fee wallet's USDC account beyond the repayment");
  });
  it("refuses the fee wallet inside the swap instruction (seen on Manifest-routed sells)", () => {
    expect(checkSponsoredMessage(message([jupiter([{ address: FEE, role: 1 }]), repay()]).compiled, swapOpts)).toBe("uses the fee wallet beyond paying fees and rent");
  });
  it("refuses lookup tables on a withdraw, unresolved tables, and short resolutions", () => {
    const table = [POOL];
    const m = message([jupiter(), repay()], FEE, table).compiled;
    expect(checkSponsoredMessage(m, { ...opts, lookups: [POOL] })).toBe("uses address lookup tables");
    expect(checkSponsoredMessage(m, swapOpts)).toBe("uses address lookup tables");
    expect(checkSponsoredMessage(m, { ...swapOpts, lookups: [] })).toBe("an account couldn't be resolved");
  });
  it("lets a swap call Jupiter but not the System program (a /submit tip or SOL transfer from the fee wallet)", () => {
    expect(checkSponsoredMessage(message([jupiter(), repay()]).compiled, opts)).toBe("calls a program this transaction type doesn't use");
    const tip = getTransferSolInstruction({ source: fee, destination: DEST, amount: BigInt(1_000_000) });
    expect(checkSponsoredMessage(message([jupiter(), tip, repay()]).compiled, swapOpts)).toBe("calls a program this transaction type doesn't use");
  });
});

describe("resolveLookups", () => {
  afterEach(() => vi.unstubAllGlobals());
  // An on-chain lookup table account: 56-byte header, then 32-byte addresses.
  const tableAccount = (addresses: Address[], owner = "AddressLookupTab1e1111111111111111111111111") => ({
    owner,
    data: [Buffer.concat([Buffer.alloc(56), ...addresses.map((a) => Buffer.from(getAddressEncoder().encode(a)))]).toString("base64"), "base64"],
  });
  const chainReturns = (value: unknown[]) =>
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value } })));
  const table = [POOL, DEST_ATA, USER_ATA];
  const jup: Instruction = {
    programAddress: address(JUPITER_PROGRAM),
    accounts: [{ address: USER, role: 2 }, { address: POOL, role: 1 }, { address: USER_ATA, role: 0 }],
    data: new Uint8Array([1]),
  };
  const m = message([jup, repay()], FEE, table).compiled;
  const expected = ("addressTableLookups" in m ? (m.addressTableLookups ?? []) : []).flatMap((t) => [...t.writableIndexes, ...t.readonlyIndexes]).map((i) => table[i]);

  it("reads the table from the chain: writable then read-only, at the message's indexes", async () => {
    chainReturns([tableAccount(table)]);
    expect(expected.length).toBeGreaterThan(0);
    expect(await resolveLookups(m, "http://rpc.test")).toEqual(expected);
  });
  it("refuses a table that isn't a lookup table, is missing, or is too short", async () => {
    chainReturns([tableAccount(table, USER)]);
    expect(await resolveLookups(m, "http://rpc.test")).toBeNull();
    chainReturns([null]);
    expect(await resolveLookups(m, "http://rpc.test")).toBeNull();
    chainReturns([tableAccount([POOL])]);
    expect(await resolveLookups(m, "http://rpc.test")).toBeNull();
  });
});

describe("judgeSimulation", () => {
  const base = { err: null, feeBefore: 50_000_000, userBefore: 4_194_043 };
  it("passes when the fee wallet loses what was quoted and the user's SOL is unchanged (measured /order + payer run)", () => {
    expect(judgeSimulation({ ...base, feeAfter: 50_000_000 - 10_806, userAfter: 4_194_043, quotedLamports: 10_806 })).toBeNull();
  });
  it("refuses the rent-refund drain measured on 5 Dec: fee wallet −1,508,434, user +1,488,440", () => {
    expect(
      judgeSimulation({ ...base, feeAfter: 50_000_000 - 1_508_434, userAfter: 4_194_043 + 1_488_440, quotedLamports: 1_600_000 })
    ).toBe("user's SOL would increase (rent refund)");
  });
  it("refuses spending more than quoted, more than 0.005 SOL, or a failing simulation", () => {
    expect(judgeSimulation({ ...base, feeAfter: 50_000_000 - 1_508_434, userAfter: 4_194_043, quotedLamports: 10_806 })).toBe(
      "fee wallet would spend more than the user repays"
    );
    expect(judgeSimulation({ ...base, feeAfter: 50_000_000 - 5_000_001, userAfter: 4_194_043, quotedLamports: 6_000_000 })).toBe(
      "fee wallet would spend more than 0.005 SOL"
    );
    expect(judgeSimulation({ ...base, err: { InstructionError: [0, "Custom"] }, feeAfter: 50_000_000, userAfter: 4_194_043, quotedLamports: 1 })).toBe(
      "simulation fails"
    );
  });
});

describe("takeSponsorSlot", () => {
  it("allows 30 sponsored sends per wallet per hour", async () => {
    const t = Date.UTC(2026, 11, 6, 10, 0);
    for (let i = 0; i < SPONSORED_PER_HOUR; i++) expect(await takeSponsorSlot("walletA", t)).toBe(true);
    expect(await takeSponsorSlot("walletA", t)).toBe(false);
    expect(await takeSponsorSlot("walletB", t)).toBe(true);
    expect(await takeSponsorSlot("walletA", t + 3_600_000)).toBe(true);
  });
});

import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { getTransferCheckedInstruction } from "@solana-program/token";
import { describe, expect, it } from "vitest";
import { parseSend, type ChainTx } from "@/lib/solana/activity";
import { USDC_MINT } from "@/lib/trade/config";
import { pickPriorityFee } from "@/lib/withdraw/build";
import { simulationErrorKind } from "@/lib/withdraw/errors";
import { classifyRecipient, MEMO_PROGRAM, SPL_TOKEN_PROGRAM, SYSTEM_PROGRAM, withdrawAmountProblem } from "@/lib/withdraw/rules";
import { checkSignedWithdraw } from "@/lib/withdraw/send";

const A = "5N97KtWp35M1rEgxSvpzgA2VEbb2CsKxmtRuB1DEAe68";
const B = "7xKpaBsAdbjZG8uzNhP3cSr3MNBkqTkUXtNp7J9b9fQa";
const usdcAccount = (mint = USDC_MINT) => ({ owner: SPL_TOKEN_PROGRAM, executable: false, data: { parsed: { type: "account", info: { mint } } } });

describe("classifyRecipient", () => {
  it("accepts new addresses and wallets, flagging program-owned (off-curve) ones", () => {
    expect(classifyRecipient(B, null, USDC_MINT, false)).toEqual({ kind: "wallet", offCurve: false });
    expect(classifyRecipient(B, { owner: SYSTEM_PROGRAM, executable: false, data: ["", "base64"] }, USDC_MINT, true)).toEqual({ kind: "wallet", offCurve: true });
  });
  it("accepts an existing USDC token account", () => {
    expect(classifyRecipient(B, usdcAccount(), USDC_MINT, true)).toEqual({ kind: "usdc-account" });
  });
  it("refuses the USDC mint, other mints' accounts, Token-2022 accounts and programs", () => {
    expect(classifyRecipient(USDC_MINT, null, USDC_MINT, false).kind).toBe("invalid");
    expect(classifyRecipient(B, usdcAccount("So11111111111111111111111111111111111111112"), USDC_MINT, true).kind).toBe("invalid");
    expect(classifyRecipient(B, { owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", executable: false, data: {} }, USDC_MINT, true).kind).toBe("invalid");
    expect(classifyRecipient(B, { owner: "BPFLoaderUpgradeab1e11111111111111111111111", executable: true, data: {} }, USDC_MINT, true).kind).toBe("invalid");
  });
});

describe("withdrawAmountProblem", () => {
  it("needs a positive amount within the balance, with no beta minimum ($0.20 is fine)", () => {
    expect(withdrawAmountProblem(null, BigInt(1))).toBe("Enter an amount.");
    expect(withdrawAmountProblem(BigInt(0), BigInt(1))).toBe("Enter an amount.");
    expect(withdrawAmountProblem(BigInt(200_000), BigInt(490_000))).toBeNull();
    expect(withdrawAmountProblem(BigInt(490_000), BigInt(490_000))).toBeNull();
    expect(withdrawAmountProblem(BigInt(490_001), BigInt(490_000))).toBe("You have $0.49 available.");
  });
});

describe("simulationErrorKind and pickPriorityFee", () => {
  it("maps simulation and preflight errors", () => {
    expect(simulationErrorKind({ InstructionError: [3, { Custom: 1 }] }, ["Program log: Error: insufficient funds"])).toBe("insufficient_funds");
    expect(simulationErrorKind("InsufficientFundsForRent", null)).toBe("insufficient_sol");
    expect(simulationErrorKind("AccountNotFound", null)).toBe("insufficient_sol");
    expect(simulationErrorKind("sendTransaction failed: -32002 Blockhash not found", null)).toBe("expired");
    expect(simulationErrorKind({ InstructionError: [0, "InvalidAccountData"] }, [])).toBe("unknown");
  });
  it("takes the 75th percentile of recent fees, within bounds", () => {
    expect(pickPriorityFee([])).toBe(100_000);
    expect(pickPriorityFee([0, 100_000, 200_000, 300_000].map((f) => ({ prioritizationFee: f })))).toBe(300_000);
    expect(pickPriorityFee([{ prioritizationFee: 9e9 }])).toBe(2_000_000);
  });
});

describe("checkSignedWithdraw", () => {
  const signed = async (signer: TransactionSigner, feePayer: TransactionSigner, extra: Instruction[] = []) => {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(feePayer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash("11111111111111111111111111111111"), lastValidBlockHeight: BigInt(1) }, m),
      (m) =>
        appendTransactionMessageInstructions(
          [
            getTransferCheckedInstruction({ source: address(B), mint: address(USDC_MINT), destination: address(A), authority: signer, amount: BigInt(200_000), decimals: 6 }),
            ...extra,
          ],
          m
        )
    );
    return getBase64EncodedWireTransaction(await signTransactionMessageWithSigners(message));
  };

  it("accepts a transfer signed and paid by the sender", async () => {
    const me = await generateKeyPairSigner();
    expect(checkSignedWithdraw(await signed(me, me), me.address)).toBeNull();
  });
  it("refuses another fee payer, a missing signature, extra programs and junk", async () => {
    const me = await generateKeyPairSigner();
    const other = await generateKeyPairSigner();
    expect(checkSignedWithdraw(await signed(me, other), me.address)).toBe("fee payer isn't the sender");
    const memo: Instruction = { programAddress: address(MEMO_PROGRAM), data: new Uint8Array([104, 105]) };
    expect(checkSignedWithdraw(await signed(me, me, [memo]), me.address)).toBe("calls a program this transaction type doesn't use");
    const unsigned = getBase64EncodedWireTransaction(
      compileTransaction(
        pipe(
          createTransactionMessage({ version: 0 }),
          (m) => setTransactionMessageFeePayerSigner(me, m),
          (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash("11111111111111111111111111111111"), lastValidBlockHeight: BigInt(1) }, m)
        )
      )
    );
    expect(checkSignedWithdraw(unsigned, me.address)).toBe("not signed by the sender");
    expect(checkSignedWithdraw("not base64!", me.address)).toMatch(/isn't base64/);
  });
});

describe("parseSend", () => {
  const bal = (owner: string, amount: string, mint = USDC_MINT) => ({ mint, owner, uiTokenAmount: { uiAmountString: amount } });
  const tx = (programs: string[], pre: ReturnType<typeof bal>[], post: ReturnType<typeof bal>[]): ChainTx => ({
    blockTime: 1_765_000_000,
    transaction: {
      signatures: ["sig1"],
      message: { accountKeys: [A, ...programs], instructions: programs.map((_, i) => ({ programIdIndex: i + 1 })) },
    },
    meta: { err: null, preTokenBalances: pre, postTokenBalances: post },
  });
  const CB = "ComputeBudget111111111111111111111111111111";
  const ATA = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

  it("reads a USDC send to another wallet, including a new account for them", () => {
    expect(parseSend(tx([CB, CB, ATA, SPL_TOKEN_PROGRAM], [bal(A, "0.49")], [bal(A, "0.29"), bal(B, "0.2")]), A, USDC_MINT)).toEqual({
      signature: "sig1",
      time: 1_765_000_000_000,
      side: "send",
      assetId: "usdc",
      shares: 0.2,
      usd: 0.2,
      to: B,
    });
  });
  it("ignores swaps (a DEX program), sends to yourself and money coming in", () => {
    const JUP = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
    expect(parseSend(tx([JUP], [bal(A, "0.49"), bal(B, "10")], [bal(A, "0.29"), bal(B, "10.2")]), A, USDC_MINT)).toBeNull();
    expect(parseSend(tx([SPL_TOKEN_PROGRAM], [bal(A, "0.49")], [bal(A, "0.49")]), A, USDC_MINT)).toBeNull();
    expect(parseSend(tx([SPL_TOKEN_PROGRAM], [bal(A, "0.29"), bal(B, "0.2")], [bal(A, "0.49"), bal(B, "0")]), A, USDC_MINT)).toBeNull();
  });
});

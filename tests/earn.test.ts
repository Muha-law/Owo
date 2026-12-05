import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
} from "@solana/kit";
import { describe, expect, it } from "vitest";
import { exceedsWithdrawable } from "@/lib/earn/build";
import { JL_USDC_MINT, LEND_PROGRAM } from "@/lib/earn/lend";
import { parseEarn, parseSend, type ChainTx } from "@/lib/solana/activity";
import { USDC_MINT } from "@/lib/trade/config";
import { COMPUTE_BUDGET_PROGRAM, MEMO_PROGRAM } from "@/lib/withdraw/rules";
import { checkSignedWithdraw } from "@/lib/withdraw/send";

const A = "5N97KtWp35M1rEgxSvpzgA2VEbb2CsKxmtRuB1DEAe68";
const bal = (owner: string, amount: string, mint = USDC_MINT) => ({ mint, owner, uiTokenAmount: { uiAmountString: amount } });
const tx = (pre: ReturnType<typeof bal>[], post: ReturnType<typeof bal>[]): ChainTx => ({
  blockTime: 1_765_000_000,
  transaction: { signatures: ["sig1"], message: { accountKeys: [A, LEND_PROGRAM], instructions: [{ programIdIndex: 1 }] } },
  meta: { err: null, preTokenBalances: pre, postTokenBalances: post },
});

describe("parseEarn", () => {
  it("reads a deposit (USDC down, jlUSDC up) and a withdrawal (the reverse)", () => {
    const deposit = parseEarn(tx([bal(A, "1")], [bal(A, "0.5"), bal(A, "0.466332", JL_USDC_MINT)]), A, USDC_MINT, JL_USDC_MINT);
    expect(deposit).toMatchObject({ side: "earn_in", assetId: "usdc", usd: 0.5 });
    const withdrawal = parseEarn(tx([bal(A, "0.5"), bal(A, "0.466332", JL_USDC_MINT)], [bal(A, "1.000001"), bal(A, "0", JL_USDC_MINT)]), A, USDC_MINT, JL_USDC_MINT);
    expect(withdrawal).toMatchObject({ side: "earn_out", usd: 0.500001 });
  });
  it("ignores transactions that move anything else, and isn't mistaken for a send", () => {
    const withOther = tx([bal(A, "1"), bal(A, "1", "So11111111111111111111111111111111111111112")], [bal(A, "0.5"), bal(A, "0.4", JL_USDC_MINT), bal(A, "0.9", "So11111111111111111111111111111111111111112")]);
    expect(parseEarn(withOther, A, USDC_MINT, JL_USDC_MINT)).toBeNull();
    const deposit = tx([bal(A, "1")], [bal(A, "0.5"), bal(A, "0.466332", JL_USDC_MINT)]);
    expect(parseSend(deposit, A, USDC_MINT)).toBeNull();
  });
});

describe("exceedsWithdrawable", () => {
  it("stops withdrawals above what the vault can pay out now, and never blocks when that's unknown", () => {
    expect(exceedsWithdrawable(BigInt(101), "100")).toBe(true);
    expect(exceedsWithdrawable(BigInt(100), "100")).toBe(false);
    expect(exceedsWithdrawable(BigInt(10) ** BigInt(15), null)).toBe(false);
  });
});

describe("the Earn send check", () => {
  const EARN = new Set([COMPUTE_BUDGET_PROGRAM, LEND_PROGRAM]);
  const signed = async (program: string) => {
    const me = await generateKeyPairSigner();
    const ix: Instruction = { programAddress: address(program), data: new Uint8Array([1]) };
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(me, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash("11111111111111111111111111111111"), lastValidBlockHeight: BigInt(1) }, m),
      (m) => appendTransactionMessageInstructions([ix], m)
    );
    return { me, base64: getBase64EncodedWireTransaction(await signTransactionMessageWithSigners(message)) };
  };
  it("accepts Lend transactions and refuses other programs", async () => {
    const ok = await signed(LEND_PROGRAM);
    expect(checkSignedWithdraw(ok.base64, ok.me.address, EARN)).toBeNull();
    const other = await signed(MEMO_PROGRAM);
    expect(checkSignedWithdraw(other.base64, other.me.address, EARN)).toMatch(/program/);
  });
});

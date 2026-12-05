import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createKeyPairSignerFromBytes,
  createNoopSigner,
  createTransactionMessage,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  generateKeyPairSigner,
  partiallySignTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type KeyPairSigner,
} from "@solana/kit";
import { getTransferCheckedInstruction } from "@solana-program/token";
import { repaymentRaw } from "@/lib/sponsor/price";
import { checkSponsoredTx } from "@/lib/sponsor/test";
import { macOf } from "@/lib/sponsor/wallet";
import { USDC_MINT } from "@/lib/trade/config";

describe("repaymentRaw", () => {
  it("charges the SOL spent at the SOL price plus 10%, rounded up, at least $0.01", () => {
    expect(repaymentRaw(10_806, 56.66)).toBe(BigInt(10_000)); // ≈ $0.00067: the $0.01 floor
    expect(repaymentRaw(1_559_560, 56.66)).toBe(BigInt(97_202)); // new xStock account ≈ $0.0884 → +10%
    expect(repaymentRaw(10_000, null)).toBeNull();
    expect(repaymentRaw(-1, 56.66)).toBeNull();
  });
});

describe("checkSponsoredTx", () => {
  let fee: KeyPairSigner;
  let user: KeyPairSigner;
  const saved = process.env.SPONSOR_SECRET_KEY;

  beforeAll(async () => {
    const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    const seed = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).slice(-32);
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const secret = new Uint8Array([...seed, ...pub]);
    process.env.SPONSOR_SECRET_KEY = getBase58Decoder().decode(secret);
    fee = await createKeyPairSignerFromBytes(secret);
    user = await generateKeyPairSigner();
  });
  afterAll(() => {
    process.env.SPONSOR_SECRET_KEY = saved;
  });

  const build = (amount: bigint, feePayer = fee.address) =>
    compileTransaction(
      pipe(
        createTransactionMessage({ version: 0 }),
        (m) => setTransactionMessageFeePayerSigner(createNoopSigner(feePayer), m),
        (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash("11111111111111111111111111111111"), lastValidBlockHeight: BigInt(1) }, m),
        (m) =>
          appendTransactionMessageInstructions(
            [
              getTransferCheckedInstruction({
                source: address("11111111111111111111111111111112"),
                mint: address(USDC_MINT),
                destination: address("11111111111111111111111111111113"),
                authority: createNoopSigner(user.address),
                amount,
                decimals: 6,
              }),
            ],
            m
          )
      )
    );

  it("accepts the exact message the server built, signed by the user only", async () => {
    const tx = build(BigInt(10_000));
    const mac = macOf(new Uint8Array(tx.messageBytes));
    const signed = await partiallySignTransaction([user.keyPair], tx);
    expect(checkSponsoredTx(getBase64EncodedWireTransaction(signed), mac, user.address, fee.address)).toBeNull();
  });

  it("refuses a changed message, a missing user signature, another fee payer, or a fee-wallet signature", async () => {
    const mac = macOf(new Uint8Array(build(BigInt(10_000)).messageBytes));
    const tampered = await partiallySignTransaction([user.keyPair], build(BigInt(1))); // user lowered the repayment
    expect(checkSponsoredTx(getBase64EncodedWireTransaction(tampered), mac, user.address, fee.address)).toBe("not a transaction this server built");

    const unsigned = build(BigInt(10_000));
    expect(checkSponsoredTx(getBase64EncodedWireTransaction(unsigned), mac, user.address, fee.address)).toBe("not signed by the user");

    const other = await partiallySignTransaction([user.keyPair], build(BigInt(10_000), user.address));
    expect(checkSponsoredTx(getBase64EncodedWireTransaction(other), macOf(new Uint8Array(other.messageBytes)), user.address, fee.address)).toBe(
      "fee payer isn't the fee wallet"
    );

    const both = await partiallySignTransaction([user.keyPair, fee.keyPair], build(BigInt(10_000)));
    expect(checkSponsoredTx(getBase64EncodedWireTransaction(both), mac, user.address, fee.address)).toBe("already signed by the fee wallet");
    expect(checkSponsoredTx("not base64!", mac, user.address, fee.address)).toBe("signedTransaction doesn't decode");
  });
});

import { createHmac, timingSafeEqual } from "node:crypto";
import { createKeyPairSignerFromBytes, getBase58Encoder, type KeyPairSigner } from "@solana/kit";

/**
 * owó's fee-payer wallet (server only). SPONSOR_SECRET_KEY is a base58 64-byte Solana secret key; it is never logged
 * or sent anywhere. Null when sponsoring isn't set up, so callers fall back to the user paying SOL.
 */
let signer: Promise<KeyPairSigner> | null = null;
export function sponsorSigner(): Promise<KeyPairSigner> | null {
  const secret = process.env.SPONSOR_SECRET_KEY;
  if (!secret) return null;
  signer ??= createKeyPairSignerFromBytes(getBase58Encoder().encode(secret));
  return signer;
}

// The server only co-signs a message it built itself: build returns this tag over the message and its context
// (network, kind, the lamports the repayment was priced for); send checks it, so none of them can be changed.
const tagOf = (message: Uint8Array, context: string) =>
  createHmac("sha256", `owo-sponsor-mac:${process.env.SPONSOR_SECRET_KEY ?? ""}`).update(message).update(`|${context}`).digest();

export const macOf = (message: Uint8Array, context: string) => tagOf(message, context).toString("base64url");

export function macMatches(message: Uint8Array, context: string, mac: string): boolean {
  const want = tagOf(message, context);
  const given = Buffer.from(mac, "base64url");
  return given.length === want.length && timingSafeEqual(given, want);
}

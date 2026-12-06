import { getBase64Encoder, getCompiledTransactionMessageDecoder, getTransactionDecoder } from "@solana/kit";
import { rpc, SolanaRpcError } from "@/lib/solana/balances";
import { simulationErrorKind, type WithdrawErrorKind } from "./errors";
import { WITHDRAW_PROGRAMS } from "./rules";

export type SendResult =
  | { status: "success"; signature: string }
  /** Not confirmed yet when we stopped waiting: it may still land. Never retried automatically. */
  | { status: "pending"; signature: string }
  | { status: "failed"; error: WithdrawErrorKind; signature: string | null };

// A signed transfer is well under 1232 bytes (≈ 1644 base64 chars).
const BASE64_TX = /^[A-Za-z0-9+/]{100,2000}={0,2}$/;
const WAIT_MS = 22_000; // fits a serverless function's time limit
const POLL_MS = 1_500;

/**
 * Checks that a signed transaction is a withdraw from `from`: its fee payer, signed, and only calling the programs a
 * withdraw uses. Keeps this route from relaying anything else. Returns a reason (field names only) or null.
 */
export function checkSignedWithdraw(base64: string, from: string, allowed: ReadonlySet<string> = WITHDRAW_PROGRAMS): string | null {
  if (!BASE64_TX.test(base64)) return "signedTransaction isn't base64 of 100–2000 chars";
  try {
    const tx = getTransactionDecoder().decode(getBase64Encoder().encode(base64));
    const message = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
    if (message.version === 1) return "unexpected transaction version"; // we build version 0
    if (message.staticAccounts[0] !== from) return "fee payer isn't the sender";
    if (!(tx.signatures as Record<string, unknown>)[from]) return "not signed by the sender";
    const programs = message.instructions.map((i) => message.staticAccounts[i.programAddressIndex]);
    if (programs.some((p) => !p || !allowed.has(p))) return "calls a program this transaction type doesn't use";
    return null;
  } catch {
    return "signedTransaction doesn't decode";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends the user-signed transfer through our RPC and waits for confirmation. The same signed bytes are re-sent while
 * waiting (same signature, so it can't land twice). Ends as success, failed (it can't land) or pending.
 */
export async function sendWithdraw(signed: string, lastValidBlockHeight: number, rpcUrl?: string): Promise<SendResult> {
  let signature: string;
  try {
    // Preflight on: a transfer that would fail is refused here, before anything is sent.
    signature = await rpc<string>("sendTransaction", [signed, { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 0 }], rpcUrl);
  } catch (err) {
    const text = err instanceof SolanaRpcError ? err.message : "send failed";
    console.error(`[withdraw] send refused: ${text.slice(0, 300)}`);
    return { status: "failed", error: simulationErrorKind(text, null), signature: null };
  }

  const start = Date.now();
  while (Date.now() - start < WAIT_MS) {
    await sleep(POLL_MS);
    const status = await rpc<{ value: ({ err: unknown; confirmationStatus: string | null } | null)[] }>("getSignatureStatuses", [[signature]], rpcUrl).catch(() => null);
    const s = status?.value[0];
    if (s?.err) {
      console.error(`[withdraw] failed on chain: ${signature} ${JSON.stringify(s.err)}`);
      return { status: "failed", error: simulationErrorKind(s.err, null), signature };
    }
    if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return { status: "success", signature };
    if (!s) {
      // Past its last valid block and still unseen: it can no longer land.
      const height = await rpc<number>("getBlockHeight", [{ commitment: "confirmed" }], rpcUrl).catch(() => 0);
      if (height > lastValidBlockHeight) return { status: "failed", error: "expired", signature: null };
      await rpc<string>("sendTransaction", [signed, { encoding: "base64", skipPreflight: true, maxRetries: 0 }], rpcUrl).catch(() => null);
    }
  }
  return { status: "pending", signature };
}

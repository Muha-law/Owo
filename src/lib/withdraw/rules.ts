import { formatUsd } from "@/lib/format";

// Pure rules for Withdraw (USDC on Solana to another address), shared by the browser and the server.

export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
/** Every program a withdraw transaction may call; anything else isn't one of ours. */
export const WITHDRAW_PROGRAMS = new Set([COMPUTE_BUDGET_PROGRAM, ATA_PROGRAM, SPL_TOKEN_PROGRAM]);
/** Programs a plain USDC send can contain (other wallets also add memos). Used to tell sends from swaps. */
export const SEND_PROGRAMS = new Set([...WITHDRAW_PROGRAMS, MEMO_PROGRAM]);

/** getAccountInfo (jsonParsed) fields we read. */
export interface AccountInfo {
  owner: string;
  executable: boolean;
  data: unknown;
}

export type Recipient =
  /** A wallet (or a new, empty address): USDC goes to its USDC account, created if missing. offCurve: a program-owned address. */
  | { kind: "wallet"; offCurve: boolean }
  /** An existing USDC token account: USDC goes straight into it. */
  | { kind: "usdc-account" }
  | { kind: "invalid" };

/** What the address is, from its account (null: doesn't exist yet, so it's a new wallet). */
export function classifyRecipient(address: string, account: AccountInfo | null, usdcMint: string, offCurve: boolean): Recipient {
  if (address === usdcMint) return { kind: "invalid" };
  if (!account || account.owner === SYSTEM_PROGRAM) return account?.executable ? { kind: "invalid" } : { kind: "wallet", offCurve };
  if (account.owner === SPL_TOKEN_PROGRAM) {
    const parsed = (account.data as { parsed?: { type?: string; info?: { mint?: string } } } | null)?.parsed;
    if (parsed?.type === "account" && parsed.info?.mint === usdcMint) return { kind: "usdc-account" };
  }
  // Programs, Token-2022 accounts, other mints' token accounts, mints, anything else.
  return { kind: "invalid" };
}

/** Problem with the amount in raw USDC units, or null. No beta min/max: it's the user's own money. */
export function withdrawAmountProblem(raw: bigint | null, balanceRaw: bigint | null): string | null {
  if (raw === null || raw <= BigInt(0)) return "Enter an amount.";
  if (balanceRaw !== null && raw > balanceRaw) return `You have ${formatUsd(Number(balanceRaw) / 1e6)} available.`;
  return null;
}

import { SEND_PROGRAMS } from "@/lib/withdraw/rules";
import { rpc } from "./balances";

/** A transaction as getTransaction / getTransactionsForAddress return it (encoding json), fields we read. */
export interface ChainTx {
  blockTime: number | null;
  transaction: { signatures: string[]; message?: { accountKeys: string[]; instructions: { programIdIndex: number }[] } };
  meta: { err: unknown; preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null;
}

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { uiAmountString: string };
}

export interface ActivityItem {
  signature: string;
  /** ms since epoch */
  time: number | null;
  /** earn_in / earn_out: USDC into or out of Jupiter Lend Earn. */
  side: "buy" | "sell" | "send" | "receive" | "earn_in" | "earn_out";
  assetId: string;
  /** For sends: the wallet that received the USDC. */
  to?: string;
  shares: number;
  usd: number;
}

/** Sum of the owner's balance of `mint` (UI units; a wallet can hold several accounts of one mint). */
function held(rows: TokenBalance[] | undefined, owner: string, mint: string): number {
  return (rows ?? []).filter((b) => b.owner === owner && b.mint === mint).reduce((s, b) => s + Number(b.uiTokenAmount.uiAmountString), 0);
}

const round = (n: number) => Math.round(n * 1e8) / 1e8; // token decimals are ≤ 8; drops float tails

/**
 * A swap between USDC and one registry asset, read from the owner's token balances before and after.
 * Anything else (transfers, swaps that also move other tokens, failed transactions) is null.
 * Balances come from the RPC's uiAmountString. Checked 2026-12-05: in these transaction balances it is raw / 10^decimals,
 * without xStocks' scaled UI multiplier (ratio exactly 1.0 while NVDAx's multiplier was 1.0028); the activity route
 * applies the current multiplier so share counts match Home.
 */
export function parseSwap(tx: ChainTx, owner: string, usdcMint: string, idByMint: Map<string, string>): ActivityItem | null {
  if (!tx.meta || tx.meta.err) return null;
  const { preTokenBalances: pre, postTokenBalances: post } = tx.meta;
  const mints = new Set([...(pre ?? []), ...(post ?? [])].filter((b) => b.owner === owner).map((b) => b.mint));
  const changed = [...mints]
    .map((mint) => ({ mint, delta: round(held(post, owner, mint) - held(pre, owner, mint)) }))
    .filter((c) => c.delta !== 0);
  if (changed.length !== 2) return null;
  const usdc = changed.find((c) => c.mint === usdcMint);
  const asset = changed.find((c) => c.mint !== usdcMint);
  const assetId = asset && idByMint.get(asset.mint);
  if (!usdc || !asset || !assetId || Math.sign(usdc.delta) === Math.sign(asset.delta)) return null;
  return {
    signature: tx.transaction.signatures[0],
    time: tx.blockTime === null ? null : tx.blockTime * 1000,
    side: asset.delta > 0 ? "buy" : "sell",
    assetId,
    shares: Math.abs(asset.delta),
    usd: Math.abs(usdc.delta),
  };
}

/**
 * A plain USDC send from the owner to one other wallet: only the owner's USDC changed (down), one other owner's USDC
 * went up by the same amount, and every top-level program is a transfer program (so swaps, which also move SOL or
 * other tokens through a DEX, never count). Anything else is null.
 */
export function parseSend(tx: ChainTx, owner: string, usdcMint: string): ActivityItem | null {
  if (!tx.meta || tx.meta.err || !tx.transaction.message) return null;
  const { accountKeys, instructions } = tx.transaction.message;
  if (!instructions.length || instructions.some((i) => !SEND_PROGRAMS.has(accountKeys[i.programIdIndex]))) return null;
  const { preTokenBalances: pre, postTokenBalances: post } = tx.meta;
  const owners = new Set([...(pre ?? []), ...(post ?? [])].map((b) => b.owner).filter((o): o is string => !!o));
  const deltas = [...owners].map((o) => ({ owner: o, delta: round(held(post, o, usdcMint) - held(pre, o, usdcMint)) })).filter((d) => d.delta !== 0);
  const mine = deltas.find((d) => d.owner === owner);
  const theirs = deltas.filter((d) => d.owner !== owner);
  const otherMints = [...(pre ?? []), ...(post ?? [])].some((b) => b.owner === owner && b.mint !== usdcMint && round(held(post, owner, b.mint) - held(pre, owner, b.mint)) !== 0);
  if (!mine || mine.delta >= 0 || otherMints || theirs.length !== 1 || round(theirs[0].delta + mine.delta) !== 0) return null;
  return {
    signature: tx.transaction.signatures[0],
    time: tx.blockTime === null ? null : tx.blockTime * 1000,
    side: "send",
    assetId: "usdc",
    shares: -mine.delta,
    usd: -mine.delta,
    to: theirs[0].owner,
  };
}

/**
 * A Jupiter Lend Earn deposit or withdrawal: the owner's only changed balances are USDC and jlUSDC, moving in
 * opposite directions. `jlMint` is passed in so this file stays free of server-only imports.
 */
export function parseEarn(tx: ChainTx, owner: string, usdcMint: string, jlMint: string): ActivityItem | null {
  if (!tx.meta || tx.meta.err) return null;
  const { preTokenBalances: pre, postTokenBalances: post } = tx.meta;
  const mints = new Set([...(pre ?? []), ...(post ?? [])].filter((b) => b.owner === owner).map((b) => b.mint));
  const changed = [...mints].map((mint) => ({ mint, delta: round(held(post, owner, mint) - held(pre, owner, mint)) })).filter((c) => c.delta !== 0);
  const usdc = changed.find((c) => c.mint === usdcMint);
  const jl = changed.find((c) => c.mint === jlMint);
  if (changed.length !== 2 || !usdc || !jl || Math.sign(usdc.delta) === Math.sign(jl.delta)) return null;
  return {
    signature: tx.transaction.signatures[0],
    time: tx.blockTime === null ? null : tx.blockTime * 1000,
    side: usdc.delta < 0 ? "earn_in" : "earn_out",
    assetId: "usdc",
    shares: Math.abs(usdc.delta),
    usd: Math.abs(usdc.delta),
  };
}

/**
 * USDC coming in: the owner's USDC went up and nothing else of theirs changed (swaps and Earn withdrawals change a
 * second token, so they never count). This is how money arrives from an exchange, a friend or an on-ramp.
 */
export function parseReceive(tx: ChainTx, owner: string, usdcMint: string): ActivityItem | null {
  if (!tx.meta || tx.meta.err) return null;
  const { preTokenBalances: pre, postTokenBalances: post } = tx.meta;
  const mints = new Set([...(pre ?? []), ...(post ?? [])].filter((b) => b.owner === owner).map((b) => b.mint));
  const changed = [...mints].map((mint) => ({ mint, delta: round(held(post, owner, mint) - held(pre, owner, mint)) })).filter((c) => c.delta !== 0);
  if (changed.length !== 1 || changed[0].mint !== usdcMint || changed[0].delta <= 0) return null;
  return {
    signature: tx.transaction.signatures[0],
    time: tx.blockTime === null ? null : tx.blockTime * 1000,
    side: "receive",
    assetId: "usdc",
    shares: changed[0].delta,
    usd: changed[0].delta,
  };
}

/** Helius-only RPC method; one call returns full transactions (docs: helius.dev/docs/rpc/gettransactionsforaddress). */
const HISTORY_LIMIT = 100;

/** The owner's USDC ↔ registry swaps and USDC sends, newest first. shortcut: last 100 successful transactions only; add paging (paginationToken) when people trade more. */
/** `complete`: the whole history was read (under the cap), so the oldest item really is the first. */
export async function getActivity(
  owner: string,
  usdcMint: string,
  idByMint: Map<string, string>,
  jlMint: string,
): Promise<{ items: ActivityItem[]; complete: boolean }> {
  const result = await rpc<{ data: ChainTx[] }>("getTransactionsForAddress", [
    owner,
    {
      transactionDetails: "full",
      encoding: "json",
      // Jupiter and others already send version 1 transactions; a lower cap makes the whole call fail.
      maxSupportedTransactionVersion: 1,
      sortOrder: "desc",
      limit: HISTORY_LIMIT,
      commitment: "confirmed",
      filters: { status: "succeeded" },
    },
  ]);
  const items = result.data
    .map(
      (tx) =>
        parseSwap(tx, owner, usdcMint, idByMint) ?? parseEarn(tx, owner, usdcMint, jlMint) ?? parseSend(tx, owner, usdcMint) ?? parseReceive(tx, owner, usdcMint),
    )
    .filter((a): a is ActivityItem => a !== null);
  return { items, complete: result.data.length < HISTORY_LIMIT };
}

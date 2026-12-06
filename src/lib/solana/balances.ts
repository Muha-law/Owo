import { solanaRpcUrl } from "@/lib/config/env";
export { isSolanaAddress } from "./address";

export const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/** xStocks are Token-2022 tokens, so both programs are queried. */
export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const TIMEOUT_MS = 10_000;

/** getTokenAccountsByOwner with encoding jsonParsed (fields we use). */
export interface TokenAccountsResponse {
  value: {
    pubkey: string;
    account: {
      data: {
        parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmountString: string } } };
      };
    };
  }[];
}

export class SolanaRpcError extends Error {
  readonly name = "SolanaRpcError";
}

/** `url` defaults to our mainnet RPC; sponsored-fee tests pass devnet's. */
export async function rpc<T>(method: string, params: unknown[], url = solanaRpcUrl()): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  // Never include the URL: it carries the provider key.
  if (!res.ok) throw new SolanaRpcError(`${method} failed with HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
  if (body.error || body.result === undefined) {
    throw new SolanaRpcError(`${method} failed: ${body.error?.code ?? "no result"} ${body.error?.message ?? ""}`.trim());
  }
  return body.result;
}

export interface WalletState {
  /** UI amounts by mint, zero balances dropped. */
  balances: Map<string, number>;
  /** Raw amounts by mint (string: may exceed 2^53), zero balances kept. */
  raw: Map<string, string>;
  /** Mints the wallet already has a token account for, even at zero: buying those costs no rent. */
  accounts: Set<string>;
  lamports: number;
}

/** Token balances across both token programs, plus SOL. */
export async function getWallet(owner: string): Promise<WalletState> {
  const [responses, sol] = await Promise.all([
    Promise.all(
      [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].map((programId) =>
        rpc<TokenAccountsResponse>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }])
      )
    ),
    rpc<{ value: number }>("getBalance", [owner, { commitment: "confirmed" }]),
  ]);
  const raw = new Map<string, bigint>();
  for (const { value } of responses) {
    for (const { account } of value) {
      const { mint, tokenAmount } = account.data.parsed.info;
      raw.set(mint, (raw.get(mint) ?? BigInt(0)) + BigInt(tokenAmount.amount));
    }
  }
  return {
    balances: sumByMint(responses),
    raw: new Map([...raw].map(([m, n]) => [m, n.toString()])),
    accounts: new Set(raw.keys()),
    lamports: sol.value,
  };
}

interface MintInfo {
  decimals: number;
  extensions?: { extension: string; state: { multiplier?: string; newMultiplier?: string; newMultiplierEffectiveTimestamp?: number } }[];
}

/** Token-2022 scaled UI amount: the new multiplier applies from its effective time (unix seconds). */
export function currentMultiplier(info: MintInfo, nowSeconds: number): number {
  const s = info.extensions?.find((e) => e.extension === "scaledUiAmountConfig")?.state;
  if (!s?.multiplier) return 1;
  const next = s.newMultiplier && s.newMultiplierEffectiveTimestamp !== undefined && nowSeconds >= s.newMultiplierEffectiveTimestamp;
  return Number(next ? s.newMultiplier : s.multiplier);
}

/** When the current multiplier took effect (ms), if the chain shows it: only once a scheduled change has passed. */
export function multiplierSince(info: MintInfo, nowSeconds: number): number | null {
  const s = info.extensions?.find((e) => e.extension === "scaledUiAmountConfig")?.state;
  const t = s?.newMultiplierEffectiveTimestamp;
  return s?.newMultiplier && t !== undefined && t > 0 && nowSeconds >= t ? t * 1000 : null;
}

const MINT_TTL_MS = 5 * 60_000;
const mintCache = new Map<string, { at: number; info: MintInfo }>();

/** Decimals and the current UI multiplier of a mint (cached 5 minutes; multipliers change rarely, with notice). */
export async function getMintUnits(
  mint: string,
): Promise<{ decimals: number; multiplier: number; multiplierSince: number | null; previousMultiplier: number | null }> {
  let hit = mintCache.get(mint);
  if (!hit || Date.now() - hit.at > MINT_TTL_MS) {
    const res = await rpc<{ value: { data: { parsed: { info: MintInfo } } } | null }>("getAccountInfo", [
      mint,
      { encoding: "jsonParsed", commitment: "confirmed" },
    ]);
    if (!res.value) throw new SolanaRpcError("mint account not found");
    hit = { at: Date.now(), info: res.value.data.parsed.info };
    mintCache.set(mint, hit);
  }
  const now = Date.now() / 1000;
  const since = multiplierSince(hit.info, now);
  const old = hit.info.extensions?.find((e) => e.extension === "scaledUiAmountConfig")?.state.multiplier;
  // The multiplier before the latest change: known only once that change has taken effect.
  return { decimals: hit.info.decimals, multiplier: currentMultiplier(hit.info, now), multiplierSince: since, previousMultiplier: since !== null && old ? Number(old) : null };
}

/** A wallet can hold several accounts of one mint; their UI amounts add up. */
export function sumByMint(responses: TokenAccountsResponse[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const { value } of responses) {
    for (const { account } of value) {
      const { mint, tokenAmount } = account.data.parsed.info;
      totals.set(mint, (totals.get(mint) ?? 0) + Number(tokenAmount.uiAmountString));
    }
  }
  return new Map([...totals].filter(([, n]) => n > 0));
}

import { AccountRole, address, type Instruction } from "@solana/kit";
import { jupiterApiKey } from "@/lib/config/env";
import { JupiterError } from "@/lib/jupiter/client";
import { USDC_MINT } from "@/lib/trade/config";

/**
 * Jupiter Lend Earn API (beta), developers.jup.ag/docs/lend/earn/api. Server only: it uses our Jupiter key.
 * Checked live on 2026-12-05: rates are basis points (totalRate "323" = 3.23% APR, jup.ag shows it compounded as
 * 3.28% APY); convertToAssets is scaled by 1e6; positions and earnings are USDC base units (6 decimals).
 */
const BASE_URL = "https://api.jup.ag/lend/v1";
const TIMEOUT_MS = 10_000;

/** Jupiter Lend's program: the only program its deposit/withdraw instructions call (checked live). */
export const LEND_PROGRAM = "jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9";
/** jlUSDC: the classic SPL token minted into the user's own wallet for their USDC deposit (their position). */
export const JL_USDC_MINT = "9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const key = jupiterApiKey();
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(key ? { "x-api-key": key } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new JupiterError(`lend ${path.split("?")[0]} HTTP ${res.status}: ${text.slice(0, 300)}`, res.status);
  return JSON.parse(text) as T;
}

interface TokenInfo {
  address: string;
  assetAddress: string;
  totalRate: string;
  liquiditySupplyData?: { withdrawable?: string };
}

export interface EarnSummary {
  /** Yearly rate before compounding, in percent, straight from Jupiter's totalRate (basis points). */
  aprPercent: number;
  /** The user's jlUSDC and what it's worth in USDC now, base units. */
  sharesRaw: string;
  assetsRaw: string;
  /** Interest earned so far on the position, USDC base units, as Jupiter reports it. */
  earningsRaw: string;
  /** USDC the vault can pay out right now (withdrawals above this wait for the limit to grow). */
  withdrawableRaw: string | null;
}

/** The vault (rate, limits) is the same for everyone: shared for 30 s, so page loads stay inside Jupiter's rate limit. */
const VAULT_TTL_MS = 30_000;
let vaultCache: { at: number; tokens: Promise<TokenInfo[]> } | null = null;

async function usdcVault(): Promise<TokenInfo> {
  if (!vaultCache || Date.now() - vaultCache.at > VAULT_TTL_MS) {
    const tokens = call<TokenInfo[]>("/earn/tokens");
    vaultCache = { at: Date.now(), tokens };
    tokens.catch(() => (vaultCache = null)); // don't cache failures
  }
  const tokens = await vaultCache.tokens;
  const vault = tokens.find((t) => t.assetAddress === USDC_MINT);
  if (!vault || vault.address !== JL_USDC_MINT) throw new JupiterError("lend USDC vault missing or changed", 502);
  return vault;
}

/** The live USDC rate alone (APR, %), from the shared 30s vault cache. */
export const getEarnApr = async () => Number((await usdcVault()).totalRate) / 100;

export async function getEarnSummary(user: string): Promise<EarnSummary> {
  const [vault, positions, earnings] = await Promise.all([
    usdcVault(),
    call<{ token: { address: string }; shares: string; underlyingAssets: string }[]>(`/earn/positions?users=${user}`),
    call<{ address: string; earnings: string | number }[]>(`/earn/earnings?user=${user}&positions=${JL_USDC_MINT}`),
  ]);
  const position = positions.find((p) => p.token.address === JL_USDC_MINT);
  return {
    aprPercent: Number(vault.totalRate) / 100,
    sharesRaw: position?.shares ?? "0",
    assetsRaw: position?.underlyingAssets ?? "0",
    earningsRaw: String(earnings.find((e) => e.address === JL_USDC_MINT)?.earnings ?? "0"),
    withdrawableRaw: vault.liquiditySupplyData?.withdrawable ?? null, // unknown: don't block on it
  };
}

interface ApiInstruction {
  programId: string;
  accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
  data: string;
}

/**
 * Deposit/withdraw (USDC amount) or redeem (jlUSDC shares) instructions for `signer`. Refuses anything that calls a
 * program other than Lend's or needs another signer, so a changed API can't slip anything else into what the user signs.
 */
export async function earnInstructions(kind: "deposit" | "withdraw" | "redeem", signer: string, raw: bigint): Promise<Instruction[]> {
  const body = { asset: USDC_MINT, signer, ...(kind === "redeem" ? { shares: raw.toString() } : { amount: raw.toString() }) };
  const { instructions } = await call<{ instructions: ApiInstruction[] }>(`/earn/${kind}-instructions`, { method: "POST", body: JSON.stringify(body) });
  const bad = (i: ApiInstruction) => i.programId !== LEND_PROGRAM || i.accounts.some((a) => a.isSigner && a.pubkey !== signer);
  if (!instructions?.length || instructions.some(bad)) throw new JupiterError(`lend ${kind}: unexpected program or signer`, 502);
  return instructions.map((i) => ({
    programAddress: address(i.programId),
    accounts: i.accounts.map((a) => ({
      address: address(a.pubkey),
      role: a.isSigner ? (a.isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER) : a.isWritable ? AccountRole.WRITABLE : AccountRole.READONLY,
    })),
    data: Uint8Array.from(Buffer.from(i.data, "base64")),
  }));
}

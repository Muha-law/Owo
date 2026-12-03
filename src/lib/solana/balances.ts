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

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(solanaRpcUrl(), {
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

/** Token balances by mint across both token programs, in UI units. */
export async function getTokenBalances(owner: string): Promise<Map<string, number>> {
  const responses = await Promise.all(
    [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].map((programId) =>
      rpc<TokenAccountsResponse>("getTokenAccountsByOwner", [
        owner,
        { programId },
        { encoding: "jsonParsed", commitment: "confirmed" },
      ])
    )
  );
  return sumByMint(responses);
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

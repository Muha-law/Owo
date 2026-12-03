import { ConfigError } from "@/lib/config/env";
import { CoinGeckoError } from "@/lib/coingecko/client";
import { JupiterError } from "@/lib/jupiter/client";
import { SolanaRpcError } from "@/lib/solana/balances";
import { UNAVAILABLE_MESSAGE } from "./messages";

export function errorJson(status: number, code: string, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** Maps failures to status codes. Logs the detail (never contains the API key); the client gets a generic message. */
export function errorResponse(err: unknown): Response {
  const { status, code, headers } = classify(err);
  console.error(`[api] ${code}:`, err instanceof Error ? `${err.name}: ${err.message}` : typeof err);
  return errorJson(status, code, UNAVAILABLE_MESSAGE, headers);
}

function classify(err: unknown): { status: number; code: string; headers?: HeadersInit } {
  if (err instanceof ConfigError) return { status: 503, code: "config_error" };
  if (err instanceof SolanaRpcError) return { status: 502, code: "upstream_rpc" };
  if (err instanceof JupiterError) return err.status === 429 ? { status: 503, code: "rate_limited" } : { status: 502, code: "upstream_jupiter" };
  if (err instanceof DOMException && err.name === "TimeoutError") return { status: 504, code: "upstream_timeout" };
  if (!(err instanceof CoinGeckoError)) return { status: 500, code: "internal_error" };
  if (err.kind === "rate_limit") {
    const retry = err.retryAfterSeconds;
    return { status: 503, code: "rate_limited", headers: retry !== undefined ? { "retry-after": String(retry) } : undefined };
  }
  if (err.kind === "timeout") return { status: 504, code: "upstream_timeout" };
  return { status: 502, code: `upstream_${err.kind}` };
}

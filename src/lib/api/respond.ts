import { ConfigError } from "@/lib/config/env";
import { CoinGeckoError } from "@/lib/coingecko/client";

export function errorJson(status: number, code: string, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** Maps known failures to status codes. Messages never contain the API key. */
export function errorResponse(err: unknown): Response {
  if (err instanceof ConfigError) return errorJson(503, "config_error", err.message);
  if (err instanceof CoinGeckoError) {
    switch (err.kind) {
      case "rate_limit": {
        const retry = err.retryAfterSeconds;
        const headers = retry !== undefined ? { "retry-after": String(retry) } : undefined;
        return errorJson(503, "rate_limited", "Price data is busy. Try again shortly.", headers);
      }
      case "timeout":
        return errorJson(504, "upstream_timeout", err.message);
      default:
        return errorJson(502, `upstream_${err.kind}`, err.message);
    }
  }
  console.error("Unhandled API error", err instanceof Error ? err.name : typeof err);
  return errorJson(500, "internal_error", "Something went wrong.");
}

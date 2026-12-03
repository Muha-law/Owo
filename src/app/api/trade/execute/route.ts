import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { findAsset } from "@/lib/assets/registry";
import { executeTrade } from "@/lib/trade/service";

const limit = createRateLimiter(10, 60_000);
// A v0 swap transaction is ≤ 1232 bytes (≈ 1644 base64 chars).
const BASE64_TX = /^[A-Za-z0-9+/]{100,2000}={0,2}$/;

/**
 * POST /api/trade/execute { asset, side, requestId, signedTransaction }
 * Forwards a transaction the user already signed in their wallet to Jupiter's /execute, which lands and
 * confirms it. It is never also sent through our RPC. Errors reach the user only as plain-language kinds.
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const asset = findAsset(String(body?.asset ?? ""));
  const side = body?.side;
  const requestId = String(body?.requestId ?? "");
  const signedTransaction = String(body?.signedTransaction ?? "");
  if (!asset || asset.kind === "cash" || (side !== "buy" && side !== "sell") || !/^[w-]{8,64}$/.test(requestId) || !BASE64_TX.test(signedTransaction)) {
    return errorJson(400, "invalid_trade", "Invalid trade request");
  }
  try {
    return Response.json(await executeTrade(asset, side, signedTransaction, requestId), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

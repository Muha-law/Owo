import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { parseExecuteRequest } from "@/lib/trade/executeRequest";
import { count, later } from "@/lib/stats/store";
import { executeTrade } from "@/lib/trade/service";

const limit = createRateLimiter(10, 60_000);

/**
 * POST /api/trade/execute { asset, side, requestId, signedTransaction (base64) }
 * Forwards a transaction the user already signed in their wallet to Jupiter's /execute, which lands and
 * confirms it. It is never also sent through our RPC. Errors reach the user only as plain-language kinds.
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  }
  const parsed = await parseExecuteRequest(await request.json().catch(() => null));
  if (!parsed.ok) {
    console.error(`[trade] execute rejected: ${parsed.problems.join("; ")}`); // field names and types only
    return errorJson(400, "invalid_trade", "Invalid trade request");
  }
  const { asset, side, signedTransaction, requestId } = parsed.value;
  try {
    const result = await executeTrade(asset, side, signedTransaction, requestId);
    if (result.status === "success") later(() => count(side === "buy" ? "buys" : "sells", result.usd ?? undefined));
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

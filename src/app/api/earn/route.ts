import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getEarnSummary } from "@/lib/earn/lend";

const limit = createRateLimiter(60, 60_000);

/** GET /api/earn?address= → EarnSummary: Jupiter Lend's live USDC rate and this wallet's position. */
export async function GET(request: Request) {
  const address = new URL(request.url).searchParams.get("address"); // read outside try: prerender bail-out must not be caught
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  if (!address || !isAddress(address)) return errorJson(400, "invalid_address", "Invalid address");
  try {
    return Response.json(await getEarnSummary(address), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

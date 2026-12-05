import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getNairaHistory } from "@/lib/coingecko/charts";

const limit = createRateLimiter(30, 60_000); // per IP: protects the CoinGecko quota
const TEN_YEARS_MS = 10 * 365 * 86_400_000;

/** GET /api/fx/ngn?since=<unix ms> → { points: [ms, naira per dollar][] } from CoinGecko's USDC price in NGN. */
export async function GET(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  const since = Number(new URL(request.url).searchParams.get("since")); // read outside try: prerender bail-out must not be caught
  if (!Number.isSafeInteger(since) || since > Date.now() || since < Date.now() - TEN_YEARS_MS) return errorJson(400, "invalid_since", "since must be a past time in ms");
  try {
    return Response.json({ points: await getNairaHistory(since), source: "CoinGecko (USDC priced in NGN)" });
  } catch (err) {
    return errorResponse(err);
  }
}

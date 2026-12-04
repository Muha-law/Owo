import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { buildWithdraw } from "@/lib/withdraw/build";

const limit = createRateLimiter(20, 60_000);

/**
 * POST /api/withdraw/build { from, to, amount (raw USDC units) } → { ok, built } | { ok: false, error }
 * An unsigned USDC transfer for the sender's wallet to sign. Nothing is signed or sent here.
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  const body = (await request.json().catch(() => null)) as { from?: unknown; to?: unknown; amount?: unknown } | null;
  const { from, to, amount } = body ?? {};
  if (typeof from !== "string" || !isAddress(from)) return errorJson(400, "invalid_from", "Invalid sender");
  if (typeof to !== "string" || !isAddress(to)) return errorJson(400, "invalid_to", "That isn't a Solana address");
  if (typeof amount !== "string" || !/^[1-9]\d{0,15}$/.test(amount)) return errorJson(400, "invalid_amount", "Invalid amount");
  try {
    return Response.json(await buildWithdraw(from, to, BigInt(amount)), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

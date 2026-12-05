import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { buildEarn, type EarnAction } from "@/lib/earn/build";

const limit = createRateLimiter(20, 60_000);
const ACTIONS: EarnAction[] = ["deposit", "withdraw", "withdraw_all"];

/**
 * POST /api/earn/build { from, action, amount? (raw USDC units; not for withdraw_all) } → EarnBuildResult
 * An unsigned Jupiter Lend deposit or withdrawal for the user's wallet to sign. Nothing is signed or sent here.
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  const body = (await request.json().catch(() => null)) as { from?: unknown; action?: unknown; amount?: unknown } | null;
  const { from, action, amount } = body ?? {};
  if (typeof from !== "string" || !isAddress(from)) return errorJson(400, "invalid_from", "Invalid wallet");
  if (!ACTIONS.includes(action as EarnAction)) return errorJson(400, "invalid_action", "Invalid action");
  const needsAmount = action !== "withdraw_all";
  if (needsAmount && (typeof amount !== "string" || !/^[1-9]\d{0,15}$/.test(amount))) return errorJson(400, "invalid_amount", "Invalid amount");
  try {
    return Response.json(await buildEarn(from, action as EarnAction, needsAmount ? BigInt(amount as string) : null), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

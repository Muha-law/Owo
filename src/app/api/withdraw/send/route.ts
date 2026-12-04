import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { checkSignedWithdraw, sendWithdraw } from "@/lib/withdraw/send";

const limit = createRateLimiter(10, 60_000);

/**
 * POST /api/withdraw/send { from, signedTransaction (base64), lastValidBlockHeight } → SendResult
 * Sends a transfer the user already signed in their wallet. Only withdraws from `from` are accepted.
 * The body is never logged (field names and reasons only).
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  const body = (await request.json().catch(() => null)) as { from?: unknown; signedTransaction?: unknown; lastValidBlockHeight?: unknown } | null;
  const { from, signedTransaction, lastValidBlockHeight } = body ?? {};
  const problem =
    typeof from !== "string" || !isAddress(from)
      ? "from isn't an address"
      : typeof signedTransaction !== "string"
        ? "signedTransaction isn't a string"
        : !Number.isSafeInteger(lastValidBlockHeight)
          ? "lastValidBlockHeight isn't an integer"
          : checkSignedWithdraw(signedTransaction, from);
  if (problem) {
    console.error(`[withdraw] send rejected: ${problem}`);
    return errorJson(400, "invalid_withdraw", "Invalid withdraw request");
  }
  try {
    return Response.json(await sendWithdraw(signedTransaction as string, lastValidBlockHeight as number), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

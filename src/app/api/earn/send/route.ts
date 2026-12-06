import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { LEND_PROGRAM } from "@/lib/earn/lend";
import { count, later } from "@/lib/stats/store";
import { checkSignedWithdraw, sendWithdraw } from "@/lib/withdraw/send";
import { ATA_PROGRAM, COMPUTE_BUDGET_PROGRAM } from "@/lib/withdraw/rules";

const limit = createRateLimiter(10, 60_000);
/** Every top-level program an Earn transaction calls (ATA: a first deposit creates the user's jlUSDC account). */
const EARN_PROGRAMS = new Set([COMPUTE_BUDGET_PROGRAM, ATA_PROGRAM, LEND_PROGRAM]);

/**
 * POST /api/earn/send { from, signedTransaction (base64), lastValidBlockHeight } → SendResult
 * Sends a Jupiter Lend deposit/withdrawal the user already signed. Only those, paid and signed by `from`, are
 * accepted. The body is never logged.
 */
export async function POST(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  const body = (await request.json().catch(() => null)) as { from?: unknown; signedTransaction?: unknown; lastValidBlockHeight?: unknown; kind?: unknown; usd?: unknown } | null;
  const { from, signedTransaction, lastValidBlockHeight } = body ?? {};
  const problem =
    typeof from !== "string" || !isAddress(from)
      ? "from isn't an address"
      : typeof signedTransaction !== "string"
        ? "signedTransaction isn't a string"
        : !Number.isSafeInteger(lastValidBlockHeight)
          ? "lastValidBlockHeight isn't an integer"
          : checkSignedWithdraw(signedTransaction, from, EARN_PROGRAMS);
  if (problem) {
    console.error(`[earn] send rejected: ${problem}`);
    return errorJson(400, "invalid_earn", "Invalid earn request");
  }
  try {
    const result = await sendWithdraw(signedTransaction as string, lastValidBlockHeight as number);
    // Stats only: the dollar figure is what the app showed, capped at the beta limit.
    const usd = typeof body?.usd === "number" && body.usd > 0 && body.usd <= 500 ? body.usd : undefined;
    if (result.status === "success" && body?.kind === "deposit") later(() => count("earn_deposits", usd));
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

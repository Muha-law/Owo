import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { userOf } from "@/lib/auth/requestUser";
import { buildSponsorAction, type SponsorAction } from "@/lib/sponsor/build";
import { sponsorNetwork } from "@/lib/sponsor/network";
import { sendSponsored, sendUserPays } from "@/lib/sponsor/send";

const buildLimit = createRateLimiter(10, 60_000);
const MAX_RAW = BigInt(500_000_000); // $500, the app's trade cap

/**
 * Sponsored-fee test API, only when the server sets SPONSOR_NETWORK (never in production builds: 404).
 * POST { step: "build", from, action: "self" | "withdraw", to?, amountRaw?, sponsored } → SponsorBuild
 * POST { step: "send", from, signedTransaction, lastValidBlockHeight, sponsored, mac?, quotedLamports? } → SponsorSendResult
 * The network comes from the server, never the request. Bodies and signed transactions are never logged.
 */
export async function POST(request: Request) {
  const net = sponsorNetwork();
  if (!net) return new Response("Not found", { status: 404 });
  if (!(await userOf(request))) return errorJson(401, "unauthorized", "Log in first");
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const from = b?.from;
  if (typeof from !== "string" || !isAddress(from) || typeof b?.sponsored !== "boolean") return errorJson(400, "invalid", "Invalid request");
  try {
    if (b.step === "build") {
      const allowed = buildLimit(clientIp(request));
      if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
      let action: SponsorAction;
      if (b.action === "self") action = { type: "self" };
      else if (b.action === "withdraw" && typeof b.to === "string" && isAddress(b.to) && typeof b.amountRaw === "string" && /^\d{1,12}$/.test(b.amountRaw)) {
        const amountRaw = BigInt(b.amountRaw);
        if (amountRaw <= BigInt(0) || amountRaw > MAX_RAW) return errorJson(400, "invalid", "Amount must be between $0.000001 and $500");
        action = { type: "withdraw", to: b.to, amountRaw };
      } else return errorJson(400, "invalid", "Invalid request");
      return Response.json(await buildSponsorAction(net, from, action, b.sponsored), { headers: { "cache-control": "no-store" } });
    }
    const { signedTransaction, lastValidBlockHeight, mac, quotedLamports } = b;
    if (b.step !== "send" || typeof signedTransaction !== "string" || signedTransaction.length > 2000 || !Number.isSafeInteger(lastValidBlockHeight))
      return errorJson(400, "invalid", "Invalid request");
    let result;
    if (b.sponsored) {
      if (typeof mac !== "string" || mac.length > 100 || !Number.isSafeInteger(quotedLamports)) return errorJson(400, "invalid", "Invalid request");
      result = await sendSponsored(net, signedTransaction, { from, mac, quotedLamports: quotedLamports as number, lastValidBlockHeight: lastValidBlockHeight as number });
    } else result = await sendUserPays(net, signedTransaction, from, lastValidBlockHeight as number);
    if (result.status === "rejected") console.error(`[sponsor] rejected: ${result.reason}`);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

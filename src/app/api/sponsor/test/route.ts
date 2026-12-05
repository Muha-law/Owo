import { isAddress } from "@solana/kit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { userOf } from "@/lib/auth/requestUser";
import { buildSponsorTest, sendSponsorTest } from "@/lib/sponsor/test";

/**
 * Phase 1 hand test of sponsored fees, development only (404 in production builds).
 * POST { step: "build", from } → SponsorTestBuild
 * POST { step: "send", from, signedTransaction, mac, lastValidBlockHeight } → SendResult | { status: "rejected" }
 * Bodies and signed transactions are never logged.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  if (!(await userOf(request))) return errorJson(401, "unauthorized", "Log in first");
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const from = body?.from;
  if (typeof from !== "string" || !isAddress(from)) return errorJson(400, "invalid", "from isn't an address");
  try {
    if (body?.step === "build") return Response.json(await buildSponsorTest(from), { headers: { "cache-control": "no-store" } });
    const { signedTransaction, mac, lastValidBlockHeight } = body ?? {};
    if (
      body?.step !== "send" ||
      typeof signedTransaction !== "string" ||
      signedTransaction.length > 2000 ||
      typeof mac !== "string" ||
      !Number.isSafeInteger(lastValidBlockHeight)
    )
      return errorJson(400, "invalid", "Invalid request");
    const result = await sendSponsorTest(signedTransaction, mac, from, lastValidBlockHeight as number);
    if (result.status === "rejected") console.error(`[sponsor-test] rejected: ${result.reason}`);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

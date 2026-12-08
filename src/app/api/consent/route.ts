import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { userOf } from "@/lib/auth/requestUser";
import { accept, hasAccepted } from "@/lib/consent/store";

const limit = createRateLimiter(60, 60_000);

async function guard(request: Request): Promise<string | Response> {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  return (await userOf(request)) ?? errorJson(401, "unauthorized", "Log in first");
}

/** GET /api/consent → { accepted }: whether this user accepted the current risks and terms. */
export async function GET(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  try {
    return Response.json({ accepted: await hasAccepted(user) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/consent → 204: this user ticked "I understand the risks". */
export async function POST(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  try {
    await accept(user);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

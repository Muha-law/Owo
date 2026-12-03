import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { UPCOMING_IDS } from "@/lib/assets/upcoming";
import { verifyPrivyToken } from "@/lib/auth/privyToken";
import { addInterest, interestOf } from "@/lib/interest/store";

const limit = createRateLimiter(30, 60_000);

/** The logged-in Privy user, from `Authorization: Bearer <Privy access token>`. */
async function userOf(request: Request): Promise<string | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return appId && token ? verifyPrivyToken(token, appId) : null;
}

/** GET /api/interest → { assets: [ids] }: the upcoming stocks this user asked to hear about. */
export async function GET(request: Request) {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  const user = await userOf(request);
  if (!user) return errorJson(401, "unauthorized", "Log in first");
  try {
    return Response.json({ assets: await interestOf(user, UPCOMING_IDS) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/interest { asset } → 204: remember that this user wants to hear when the stock arrives. */
export async function POST(request: Request) {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  const user = await userOf(request);
  if (!user) return errorJson(401, "unauthorized", "Log in first");
  const body = (await request.json().catch(() => null)) as { asset?: unknown } | null;
  const asset = typeof body?.asset === "string" && UPCOMING_IDS.includes(body.asset) ? body.asset : null;
  if (!asset) return errorJson(400, "invalid_asset", "Unknown asset");
  try {
    await addInterest(asset, user);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

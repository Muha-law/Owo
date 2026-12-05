import { z } from "zod";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { removeSub, saveSub } from "@/lib/alerts/store";
import { userOf } from "@/lib/auth/requestUser";
import { pushConfig } from "@/lib/config/env";

const limit = createRateLimiter(20, 60_000);
const Sub = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

async function guard(request: Request): Promise<string | Response> {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  if (!pushConfig()) return errorJson(503, "alerts_unavailable", "Alerts aren't set up on this server yet.");
  return (await userOf(request)) ?? errorJson(401, "unauthorized", "Log in first");
}

/** POST /api/push { endpoint, keys } → 204: this device can receive this user's alerts. */
export async function POST(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  const parsed = Sub.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorJson(400, "invalid_subscription", "Invalid push subscription");
  try {
    await saveSub({ user, sub: parsed.data });
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

/** DELETE /api/push { endpoint } → 204: stop alerts on this device. */
export async function DELETE(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  const parsed = Sub.pick({ endpoint: true }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorJson(400, "invalid_subscription", "Invalid push subscription");
  try {
    await removeSub(user, parsed.data.endpoint);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

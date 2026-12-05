import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { MAX_ALERTS_PER_USER, NewAlert } from "@/lib/alerts/rules";
import { addAlert, alertsOf, deleteAlert } from "@/lib/alerts/store";
import { findKnownAsset } from "@/lib/assets/catalog";
import { userOf } from "@/lib/auth/requestUser";
import { pushConfig } from "@/lib/config/env";
import { getEarnApr } from "@/lib/earn/lend";

const limit = createRateLimiter(30, 60_000);

/** Rate limit, push configured, and the logged-in user (Privy token), else the error response. */
async function guard(request: Request): Promise<string | Response> {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  if (!pushConfig()) return errorJson(503, "alerts_unavailable", "Alerts aren't set up on this server yet.");
  return (await userOf(request)) ?? errorJson(401, "unauthorized", "Log in first");
}

/** GET /api/alerts → { alerts }: this user's alerts. */
export async function GET(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  try {
    return Response.json({ alerts: await alertsOf(user) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/alerts { type, ... } → { alert }. One-shot: it's removed once it fires. */
export async function POST(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  const parsed = NewAlert.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorJson(400, "invalid_alert", "Check the alert's values");
  const a = parsed.data;
  try {
    if ((await alertsOf(user)).length >= MAX_ALERTS_PER_USER) return errorJson(400, "too_many", `You can have up to ${MAX_ALERTS_PER_USER} alerts`);
    if (a.type === "price") {
      const asset = await findKnownAsset(a.assetId);
      if (!asset || asset.kind === "cash") return errorJson(400, "invalid_asset", "Unknown asset");
      return Response.json({ alert: await addAlert({ ...a, user, assetName: asset.name }) });
    }
    if (a.type === "apr") return Response.json({ alert: await addAlert({ ...a, user, baseline: await getEarnApr() }) });
    return Response.json({ alert: await addAlert({ ...a, user }) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** DELETE /api/alerts?id= → 204 */
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const user = await guard(request);
  if (typeof user !== "string") return user;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return errorJson(400, "invalid_id", "Unknown alert");
  try {
    return (await deleteAlert(user, id)) ? new Response(null, { status: 204 }) : errorJson(404, "not_found", "Unknown alert");
  } catch (err) {
    return errorResponse(err);
  }
}

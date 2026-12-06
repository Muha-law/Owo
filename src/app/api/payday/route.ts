import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { userOf } from "@/lib/auth/requestUser";
import { flagOn } from "@/lib/flags";
import { CreateRequest, MAX_CENTS, MIN_CENTS, toCents, toOwner, type PayRequest } from "@/lib/payday/request";
import { settlePending } from "@/lib/payday/settle";
import { newId, newReference, requestsOf, saveRequest } from "@/lib/payday/store";
import { count, later } from "@/lib/stats/store";

const ipLimit = createRateLimiter(30, 60_000);
/** Creating links: 10 an hour per user. */
const createLimit = createRateLimiter(10, 3_600_000);
const checkLimit = createRateLimiter(1, 15_000);

/** Payday off: 404, as if it didn't exist. Then rate limit and the logged-in user. */
async function guard(request: Request): Promise<string | Response> {
  if (!(await flagOn("payday_enabled"))) return new Response(null, { status: 404 });
  if (!ipLimit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  return (await userOf(request)) ?? errorJson(401, "unauthorized", "Log in first");
}

/** GET /api/payday → { requests }: this user's links, newest first. Checks the unpaid ones first (at most every 15 s). */
export async function GET(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  try {
    if (checkLimit(user).ok) await settlePending(user).catch((err) => console.error(`[payday] check failed: ${err instanceof Error ? err.message : "error"}`));
    const requests = (await requestsOf(user)).map(toOwner);
    return Response.json({ requests }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/payday { amount, description, name, payer?, wallet } → { request }. */
export async function POST(request: Request) {
  const user = await guard(request);
  if (typeof user !== "string") return user;
  if (!createLimit(user).ok) return errorJson(429, "rate_limited", "You've made a lot of links this hour. Try again later.");
  const parsed = CreateRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorJson(400, "invalid_request", parsed.error.issues[0]?.message ?? "Check the details");
  const { amount, wallet, ...rest } = parsed.data;
  const cents = toCents(amount);
  if (cents < MIN_CENTS || cents > MAX_CENTS) return errorJson(400, "invalid_amount", "Ask for between $1 and $5,000");
  // shortcut: the wallet is the one the logged-in app sends, not checked against the Privy account (that needs Privy's
  // server API or identity tokens); a user can only point their own links at another address, which a plain QR allows anyway.
  const r: PayRequest = { id: newId(), user, wallet, cents, reference: newReference(), createdAt: Date.now(), ...rest };
  try {
    await saveRequest(r);
    later(() => count("payday_created"));
    return Response.json({ request: toOwner(r) });
  } catch (err) {
    return errorResponse(err);
  }
}

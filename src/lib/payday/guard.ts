import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson } from "@/lib/api/respond";
import { userOf } from "@/lib/auth/requestUser";
import { flagOn } from "@/lib/flags";

const ipLimit = createRateLimiter(60, 60_000);

/** The logged-in user, else the response to send. Payday off: 404, as if it didn't exist. */
export async function paydayUser(request: Request): Promise<string | Response> {
  if (!(await flagOn("payday_enabled"))) return new Response(null, { status: 404 });
  if (!ipLimit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  return (await userOf(request)) ?? errorJson(401, "unauthorized", "Log in first");
}

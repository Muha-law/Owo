import { createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import { identityTokens, walletOf } from "@/lib/auth/requestUser";
import { paydayUser } from "@/lib/payday/guard";
import { CreateRequest, MAX_CENTS, MIN_CENTS, toCents, toOwner, type PayRequest } from "@/lib/payday/request";
import { settlePending } from "@/lib/payday/settle";
import { CASH, EARN, SplitRule } from "@/lib/payday/split";
import { allSplits, getRule, newId, newReference, requestsOf, saveRequest, saveRule } from "@/lib/payday/store";
import { count, later } from "@/lib/stats/store";

/** Creating links: 10 an hour per user. */
const createLimit = createRateLimiter(10, 3_600_000);
const checkLimit = createRateLimiter(1, 15_000);

/** GET /api/payday → { requests, rule }: this user's links, newest first, and split rule. Checks the unpaid ones first (at most every 15 s). */
export async function GET(request: Request) {
  const user = await paydayUser(request);
  if (typeof user !== "string") return user;
  try {
    if (checkLimit(user).ok) await settlePending(user).catch((err) => console.error(`[payday] check failed: ${err instanceof Error ? err.message : "error"}`));
    const [mine, splits, rule] = await Promise.all([requestsOf(user), allSplits(), getRule(user)]);
    return Response.json({ requests: mine.map((r) => toOwner(r, splits.get(r.id))), rule }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * POST /api/payday { amount, description, name, payer? } → { request }. The money goes to the user's own wallet, read
 * from their signed Privy identity token (`privy-id-token` header or cookie); an address in the body is ignored.
 */
export async function POST(request: Request) {
  const user = await paydayUser(request);
  if (typeof user !== "string") return user;
  if (!createLimit(user).ok) return errorJson(429, "rate_limited", "You've made a lot of links this hour. Try again later.");
  const parsed = CreateRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorJson(400, "invalid_request", parsed.error.issues[0]?.message ?? "Check the details");
  const { amount, ...rest } = parsed.data;
  const cents = toCents(amount);
  if (cents < MIN_CENTS || cents > MAX_CENTS) return errorJson(400, "invalid_amount", "Ask for between $1 and $5,000");
  try {
    const wallet = await walletOf(request, user);
    if (!wallet) {
      console.error(`[payday] no verified wallet: identity token ${identityTokens(request).length ? "invalid or without a Solana wallet" : "missing (is it on in the Privy dashboard?)"}`);
      return errorJson(403, "wallet_unverified", "We couldn't confirm your wallet. Log out, log back in and try again.");
    }
    const r: PayRequest = { id: newId(), user, wallet, cents, reference: newReference(), createdAt: Date.now(), ...rest };
    await saveRequest(r);
    later(() => count("payday_created"));
    return Response.json({ request: toOwner(r) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** PUT /api/payday { rule } → { rule }: saves the user's split (whole percents totalling 100; dollars, Earn or listed assets). */
export async function PUT(request: Request) {
  const user = await paydayUser(request);
  if (typeof user !== "string") return user;
  const parsed = SplitRule.safeParse(((await request.json().catch(() => null)) as { rule?: unknown } | null)?.rule);
  if (!parsed.success) return errorJson(400, "invalid_rule", parsed.error.issues[0]?.message ?? "Check your split");
  try {
    for (const { to } of parsed.data) {
      if (to === CASH || to === EARN) continue;
      const asset = await findKnownAsset(to);
      if (!asset || asset.kind === "cash" || !(await isListed(to))) return errorJson(400, "invalid_asset", "One of these assets isn't available to buy");
    }
    await saveRule(user, parsed.data);
    return Response.json({ rule: parsed.data });
  } catch (err) {
    return errorResponse(err);
  }
}

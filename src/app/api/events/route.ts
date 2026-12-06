import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { userOf } from "@/lib/auth/requestUser";
import { getWallet } from "@/lib/solana/balances";
import { countOnce, later, markActive, seenBefore } from "@/lib/stats/store";

const limit = createRateLimiter(10, 60_000);

/**
 * POST /api/events { wallet } → 204. The app calls it once a day when a logged-in user opens it: counts the sign-up
 * (first time this Privy user is seen), marks the wallet active, and counts a first deposit the first time the wallet
 * holds anything. Only hashes and counts are stored.
 */
export async function POST(request: Request) {
  if (!limit(clientIp(request)).ok) return new Response(null, { status: 429 });
  const user = await userOf(request);
  if (!user) return new Response(null, { status: 401 });
  const b = (await request.json().catch(() => null)) as { wallet?: unknown } | null;
  const wallet = typeof b?.wallet === "string" && isAddress(b.wallet) ? b.wallet : null;
  later(async () => {
    await countOnce("signups", user);
    if (!wallet) return;
    await markActive(wallet);
    // shortcut: a deposit is counted on the first app open after it lands, by that day; a deposit webhook would be exact.
    if (!(await seenBefore("first_deposits", wallet))) {
      const w = await getWallet(wallet);
      if ([...w.balances.values()].some((v) => v > 0)) await countOnce("first_deposits", wallet);
    }
  });
  return new Response(null, { status: 204 });
}

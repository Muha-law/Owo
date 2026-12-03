import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { REGISTRY } from "@/lib/assets/registry";
import { getActivity } from "@/lib/solana/activity";
import { isSolanaAddress } from "@/lib/solana/address";
import { USDC_MINT } from "@/lib/trade/config";

const ID_BY_MINT = new Map(REGISTRY.map((a) => [a.solanaMint, a.id]));
const limit = createRateLimiter(30, 60_000);

/** The wallet's buys and sells of registry assets for USDC, newest first, read from the chain. */
export async function GET(request: Request, ctx: RouteContext<"/api/wallet/[address]/activity">) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  }
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return errorJson(400, "invalid_address", "Not a Solana address");
  try {
    const items = await getActivity(address, USDC_MINT, ID_BY_MINT);
    return Response.json({ address, items, source: "Solana RPC" }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

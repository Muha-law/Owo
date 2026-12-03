import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";
import { getActivity } from "@/lib/solana/activity";
import { isSolanaAddress } from "@/lib/solana/address";
import { USDC_MINT } from "@/lib/trade/config";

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
    const { entries } = await getCatalog();
    const byId = new Map(entries.map((e) => [e.asset.id, e.asset]));
    const found = await getActivity(address, USDC_MINT, new Map(entries.map((e) => [e.asset.solanaMint, e.asset.id])));
    // Name and tile travel with each item: the browser only knows the curated list.
    const items = found.map((i) => {
      const a = byId.get(i.assetId)!;
      return { ...i, asset: { id: a.id, name: a.name, tile: a.tile } };
    });
    return Response.json({ address, items, source: "Solana RPC" }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

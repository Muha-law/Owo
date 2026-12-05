import { JL_USDC_MINT } from "@/lib/earn/lend";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";
import { REGISTRY } from "@/lib/assets/registry";
import { getActivity } from "@/lib/solana/activity";
import { isSolanaAddress } from "@/lib/solana/address";
import { getMintUnits } from "@/lib/solana/balances";
import { USDC_MINT } from "@/lib/trade/config";

const limit = createRateLimiter(30, 60_000);

/** The wallet's buys and sells of registry assets for USDC, and its USDC sends, newest first, read from the chain. */
export async function GET(request: Request, ctx: RouteContext<"/api/wallet/[address]/activity">) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  }
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return errorJson(400, "invalid_address", "Not a Solana address");
  try {
    const { entries } = await getCatalog();
    const byId = new Map([...REGISTRY, ...entries.map((e) => e.asset)].map((a) => [a.id, a])); // REGISTRY: USDC, for sends
    const { items: found, complete } = await getActivity(address, USDC_MINT, new Map(entries.map((e) => [e.asset.solanaMint, e.asset.id])), JL_USDC_MINT);
    // Transaction balances are unscaled: apply each xStock's current multiplier so share counts match Home.
    const mints = [...new Set(found.filter((i) => i.assetId !== "usdc").map((i) => byId.get(i.assetId)!.solanaMint))];
    const scale = new Map(await Promise.all(mints.map(async (m) => [m, (await getMintUnits(m).catch(() => null))?.multiplier ?? 1] as const)));
    // Name and tile travel with each item: the browser only knows the curated list.
    const items = found.map((i) => {
      const a = byId.get(i.assetId)!;
      const shares = i.assetId === "usdc" ? i.shares : i.shares * (scale.get(a.solanaMint) ?? 1);
      return { ...i, shares, asset: { id: a.id, name: a.name, tile: a.tile } };
    });
    return Response.json({ address, items, complete, source: "Solana RPC" }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

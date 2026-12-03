import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { REGISTRY } from "@/lib/assets/registry";
import { getTokenBalances, isSolanaAddress } from "@/lib/solana/balances";

const ID_BY_MINT = new Map(REGISTRY.map((a) => [a.solanaMint, a.id]));
const limit = createRateLimiter(60, 60_000); // per IP: protects our RPC quota

/**
 * Registry token balances of a Solana wallet (public chain data). Other tokens are ignored.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/wallet/[address]/balances">) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", {
      "retry-after": String(allowed.retryAfterSeconds),
    });
  }
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return errorJson(400, "invalid_address", "Not a Solana address");
  try {
    const byMint = await getTokenBalances(address);
    const balances: Record<string, number> = {};
    for (const [mint, amount] of byMint) {
      const id = ID_BY_MINT.get(mint);
      if (id) balances[id] = amount;
    }
    return Response.json({ address, balances, source: "Solana RPC" }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

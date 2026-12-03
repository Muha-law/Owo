import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";
import { getWallet, isSolanaAddress } from "@/lib/solana/balances";

const limit = createRateLimiter(60, 60_000); // per IP: protects our RPC quota

/**
 * Known-asset token balances of a Solana wallet (public chain data). Other tokens are ignored.
 * `raw` and `accounts` (registry ids with a token account, even empty) and `solLamports` feed the trade checks.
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
    const [wallet, { entries }] = await Promise.all([getWallet(address), getCatalog()]);
    const ID_BY_MINT = new Map(entries.map((e) => [e.asset.solanaMint, e.asset.id]));
    const balances: Record<string, number> = {};
    const raw: Record<string, string> = {};
    for (const [mint, amount] of wallet.balances) {
      const id = ID_BY_MINT.get(mint);
      if (id) balances[id] = amount;
    }
    for (const [mint, amount] of wallet.raw) {
      const id = ID_BY_MINT.get(mint);
      if (id) raw[id] = amount;
    }
    const accounts = [...wallet.accounts].flatMap((mint) => ID_BY_MINT.get(mint) ?? []);
    return Response.json(
      { address, balances, raw, accounts, solLamports: wallet.lamports, source: "Solana RPC" },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

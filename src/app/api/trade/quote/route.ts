import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import { isSolanaAddress } from "@/lib/solana/address";
import { checkTradeRequest, quoteTrade, TradeInputError } from "@/lib/trade/service";

// A screen polls every 10s (6 a minute); the rest is headroom for typing and retries.
const limit = createRateLimiter(30, 60_000);

/**
 * GET /api/trade/quote?asset=nvidia&side=buy&amount=<raw>&slippageBps=50[&taker=<address>]
 * Without taker: a live quote. With taker: Jupiter builds the unsigned transaction for that wallet
 * (only after the user taps Buy/Sell). Nothing is signed or sent here.
 */
export async function GET(request: Request) {
  const allowed = limit(clientIp(request));
  if (!allowed.ok) {
    return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.", { "retry-after": String(allowed.retryAfterSeconds) });
  }
  const q = new URL(request.url).searchParams;
  const taker = q.get("taker") ?? undefined;
  const req = {
    asset: await findKnownAsset(q.get("asset") ?? ""),
    side: q.get("side") ?? "",
    amount: q.get("amount") ?? "",
    slippageBps: Number(q.get("slippageBps")),
  };
  try {
    if (taker !== undefined && !isSolanaAddress(taker)) throw new TradeInputError("taker is not a Solana address");
    checkTradeRequest(req);
    // Held assets below the liquidity floor can still be sold, never bought.
    if (req.side === "buy" && !(await isListed(req.asset!.id))) throw new TradeInputError("asset is not available to buy");
    const quote = await quoteTrade({ ...req, taker });
    return Response.json(quote, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof TradeInputError) return errorJson(400, "invalid_trade", err.message);
    return errorResponse(err);
  }
}

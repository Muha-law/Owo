import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import { userOf } from "@/lib/auth/requestUser";
import { getMintUnits } from "@/lib/solana/balances";
import { buildSponsorAction, type SponsorAction } from "@/lib/sponsor/build";
import { sponsorNetwork } from "@/lib/sponsor/network";
import { sendSponsored, sendUserPays } from "@/lib/sponsor/send";
import { toRaw } from "@/lib/trade/amounts";
import { DEFAULT_SLIPPAGE_BPS, USDC_DECIMALS, USDC_MINT } from "@/lib/trade/config";
import { checkTradeRequest, TradeInputError } from "@/lib/trade/service";

const buildLimit = createRateLimiter(10, 60_000);
const MAX_RAW = BigInt(500_000_000); // $500, the app's trade cap

/**
 * Sponsored-fee test API, only when the server sets SPONSOR_NETWORK (never in production builds: 404).
 * POST { step: "build", from, action: "self" | "withdraw", to?, amountRaw?, sponsored } → SponsorBuild
 * POST { step: "build", from, action: "swap", asset, side, amount (dollars to buy / shares to sell), sponsored: true } → SponsorBuild
 *   (only with SPONSOR_SWAPS=on; mainnet only)
 * POST { step: "send", from, signedTransaction, lastValidBlockHeight, sponsored, kind?: "swap", mac?, quotedLamports? } → SponsorSendResult
 * The network comes from the server, never the request. Bodies and signed transactions are never logged.
 */
export async function POST(request: Request) {
  const net = sponsorNetwork();
  if (!net) return new Response("Not found", { status: 404 });
  if (!(await userOf(request))) return errorJson(401, "unauthorized", "Log in first");
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const from = b?.from;
  if (typeof from !== "string" || !isAddress(from) || typeof b?.sponsored !== "boolean") return errorJson(400, "invalid", "Invalid request");
  try {
    if (b.step === "build") {
      const allowed = buildLimit(clientIp(request));
      if (!allowed.ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
      let action: SponsorAction;
      if (b.action === "self") action = { type: "self" };
      else if (b.action === "withdraw" && typeof b.to === "string" && isAddress(b.to) && typeof b.amountRaw === "string" && /^\d{1,12}$/.test(b.amountRaw)) {
        const amountRaw = BigInt(b.amountRaw);
        if (amountRaw <= BigInt(0) || amountRaw > MAX_RAW) return errorJson(400, "invalid", "Amount must be between $0.000001 and $500");
        action = { type: "withdraw", to: b.to, amountRaw };
      } else if (b.action === "swap") {
        if (!net.swaps) return errorJson(400, "invalid", "Sponsored swaps are off (SPONSOR_SWAPS isn't on).");
        const asset = typeof b.asset === "string" ? await findKnownAsset(b.asset) : undefined;
        const side = b.side === "buy" || b.side === "sell" ? b.side : "";
        if (!asset || !side || typeof b.amount !== "string" || !/^d{1,9}(.d{1,9})?$/.test(b.amount)) return errorJson(400, "invalid", "Invalid request");
        let raw: bigint | null;
        if (side === "buy") raw = toRaw(b.amount, USDC_DECIMALS);
        else {
          const units = await getMintUnits(asset.solanaMint); // shares on screen = raw × multiplier
          raw = toRaw((Number(b.amount) / units.multiplier).toFixed(units.decimals), units.decimals);
        }
        try {
          const req = { asset, side, amount: String(raw ?? ""), slippageBps: DEFAULT_SLIPPAGE_BPS };
          checkTradeRequest(req); // same beta limits as the normal trade path
          if (side === "buy" && !(await isListed(asset.id))) throw new TradeInputError("asset is not available to buy");
        } catch (err) {
          if (err instanceof TradeInputError) return errorJson(400, "invalid", err.message);
          throw err;
        }
        const buy = side === "buy";
        action = {
          type: "swap",
          swap: { inputMint: buy ? USDC_MINT : asset.solanaMint, outputMint: buy ? asset.solanaMint : USDC_MINT, amountRaw: raw!, slippageBps: DEFAULT_SLIPPAGE_BPS, buy },
        };
      } else return errorJson(400, "invalid", "Invalid request");
      return Response.json(await buildSponsorAction(net, from, action, b.sponsored), { headers: { "cache-control": "no-store" } });
    }
    const { signedTransaction, lastValidBlockHeight, mac, quotedLamports } = b;
    if (b.step !== "send" || typeof signedTransaction !== "string" || signedTransaction.length > 2000 || !Number.isSafeInteger(lastValidBlockHeight))
      return errorJson(400, "invalid", "Invalid request");
    let result;
    if (b.sponsored) {
      if (typeof mac !== "string" || mac.length > 100 || !Number.isSafeInteger(quotedLamports)) return errorJson(400, "invalid", "Invalid request");
      // The MAC binds the kind, so relabelling a transaction fails the check.
      const kind = b.kind === "swap" ? "swap" : "withdraw";
      result = await sendSponsored(net, signedTransaction, { from, mac, quotedLamports: quotedLamports as number, lastValidBlockHeight: lastValidBlockHeight as number, kind });
    } else result = await sendUserPays(net, signedTransaction, from, lastValidBlockHeight as number);
    if (result.status === "rejected") console.error(`[sponsor] rejected: ${result.reason}`);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

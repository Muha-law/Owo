import type { Asset } from "@/lib/assets/registry";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { executeOrder, getOrder, JupiterError, type OrderParams } from "@/lib/jupiter/client";
import { getMintUnits, rpc } from "@/lib/solana/balances";
import { SAFE_SOL_LAMPORTS, SLIPPAGE_OPTIONS_BPS, TRADE_LIMITS, USDC_DECIMALS, USDC_MINT } from "./config";
import { executeErrorKind, orderErrorKind, type TradeErrorKind } from "./errors";
import { fromRaw } from "./amounts";
import { toTradeQuote, type JupiterOrder, type TradeQuote, type TradeSide } from "./quote";

export class TradeInputError extends Error {
  readonly name = "TradeInputError";
}

export interface TradeRequest {
  asset: Asset;
  side: TradeSide;
  /** Raw units of what's being spent: USDC when buying, the asset when selling. */
  amount: string;
  slippageBps: number;
  taker?: string;
}

/** Checks a trade request against the beta rules. Throws TradeInputError with a message for the 400. */
export function checkTradeRequest(r: { asset: Asset | undefined; side: string; amount: string; slippageBps: number }): asserts r is TradeRequest {
  if (!r.asset || r.asset.kind === "cash") throw new TradeInputError("unknown or untradable asset");
  if (r.side !== "buy" && r.side !== "sell") throw new TradeInputError("side must be buy or sell");
  if (!/^[1-9]\d{0,19}$/.test(r.amount)) throw new TradeInputError("amount must be a positive whole number of raw units");
  if (!(SLIPPAGE_OPTIONS_BPS as readonly number[]).includes(r.slippageBps)) throw new TradeInputError("unsupported slippage");
  if (r.side === "buy") {
    const usd = fromRaw(r.amount, USDC_DECIMALS);
    if (usd < TRADE_LIMITS.minUsd || usd > TRADE_LIMITS.maxUsd) throw new TradeInputError("amount outside the beta limits");
  }
}

/**
 * Jupiter's order. A wallet too low on SOL gets a bare "Failed to get quotes" (see SAFE_SOL_LAMPORTS): if the same trade
 * has a price without the wallet, and the wallet is under that line, SOL is the reason, so the quote comes back saying so.
 */
async function orderFor(p: OrderParams): Promise<{ order: JupiterOrder; lowSol: boolean }> {
  try {
    return { order: await getOrder(p), lowSol: false };
  } catch (err) {
    if (!p.taker || !(err instanceof JupiterError) || err.status !== 400 || !err.message.includes("Failed to get quotes")) throw err;
    const { value } = await rpc<{ value: number }>("getBalance", [p.taker, { commitment: "confirmed" }]);
    if (value >= SAFE_SOL_LAMPORTS) throw err;
    const order = await getOrder({ ...p, taker: undefined });
    console.error(`[trade] order not built: low SOL (${value} lamports)`);
    return { order, lowSol: true };
  }
}

/** A quote (no taker) or a built, unsigned order (taker), in display units. */
export async function quoteTrade(r: TradeRequest): Promise<TradeQuote> {
  const buy = r.side === "buy";
  const [{ order, lowSol }, units, solUsd] = await Promise.all([
    orderFor({
      inputMint: buy ? USDC_MINT : r.asset.solanaMint,
      outputMint: buy ? r.asset.solanaMint : USDC_MINT,
      amount: r.amount,
      slippageBps: r.slippageBps,
      taker: r.taker,
    }),
    getMintUnits(r.asset.solanaMint),
    getSimplePrices(["solana"]).then((p) => p.solana?.usd ?? null, () => null), // only for the fee in dollars
  ]);
  const quote = { ...toTradeQuote(order, r.side, units, lowSol ? "insufficient_sol" : orderErrorKind(order.errorCode)), solUsd };
  // Sells are capped on their dollar value (+2% leeway: the screen checks at CoinGecko's price).
  if (!buy && quote.usd > TRADE_LIMITS.maxUsd * 1.02) throw new TradeInputError("amount outside the beta limits");
  if (order.errorCode !== undefined) console.error(`[trade] order not built: router=${order.router} code=${order.errorCode} ${order.errorMessage ?? ""}`);
  return quote;
}

export type TradeResult =
  | { status: "success"; signature: string; shares: number | null; usd: number | null }
  | { status: "failed"; error: TradeErrorKind; signature: string | null };

/** Sends the user-signed transaction through Jupiter, which lands and confirms it. */
export async function executeTrade(asset: Asset, side: TradeSide, signedTransaction: string, requestId: string): Promise<TradeResult> {
  const res = await executeOrder(signedTransaction, requestId);
  if (res.status === "Success" && res.signature) {
    const units = await getMintUnits(asset.solanaMint).catch(() => null);
    const shareRaw = side === "buy" ? res.outputAmountResult : res.inputAmountResult;
    const usdRaw = side === "buy" ? res.inputAmountResult : res.outputAmountResult;
    return {
      status: "success",
      signature: res.signature,
      shares: units && shareRaw ? fromRaw(shareRaw, units.decimals, units.multiplier) : null,
      usd: usdRaw ? fromRaw(usdRaw, USDC_DECIMALS) : null,
    };
  }
  console.error(`[trade] execute failed: code=${res.code ?? "none"} signature=${res.signature ?? "none"} error=${res.error ?? "none"}`);
  return { status: "failed", error: executeErrorKind(res.code, res.error), signature: res.signature ?? null };
}

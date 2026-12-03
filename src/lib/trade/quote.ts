import { USDC_DECIMALS } from "./config";
import { fromRaw, type SolCost } from "./amounts";
import type { TradeErrorKind } from "./errors";

export type TradeSide = "buy" | "sell";

/** Fields we use from Jupiter Swap API V2 GET /order (developers.jup.ag/docs/api-reference/swap/order). */
export interface JupiterOrder {
  inAmount: string;
  outAmount: string;
  /** Min output after slippage, raw. */
  otherAmountThreshold: string;
  slippageBps: number;
  /** Percentage points: −0.1 means the output is worth 0.1% less than the input. */
  priceImpact?: number;
  /** Total fee, incl. Jupiter's per-pair platform fee (10 bps for USDC/xStocks). */
  feeBps: number;
  signatureFeeLamports: number;
  prioritizationFeeLamports: number;
  rentFeeLamports: number;
  gasless: boolean;
  router: string;
  requestId: string;
  /** Unsigned base64 when a taker was given; null for a quote; "" when it couldn't be built (see errorCode). */
  transaction?: string | null;
  lastValidBlockHeight?: string;
  errorCode?: number;
  errorMessage?: string;
}

/** What the screen shows. Shares are UI shares (raw × the token's scaled UI multiplier). */
export interface TradeQuote {
  side: TradeSide;
  usd: number;
  shares: number;
  pricePerShare: number;
  /** Cost of the trade's price impact in %, ≥ 0 (a favourable quote shows 0). */
  impactPct: number;
  /** Least you can receive after slippage: shares when buying, dollars when selling. */
  minReceived: number;
  slippageBps: number;
  feeBps: number;
  requestId: string;
  /** Present only on a built order: exact fees and the unsigned transaction. */
  built: {
    transaction: string;
    cost: SolCost;
    gasless: boolean;
  } | null;
  /** Jupiter couldn't build it (e.g. insufficient funds), mapped to our kinds. */
  problem: TradeErrorKind | null;
  /** CoinGecko's SOL price, to show the network fee in dollars; set by the service. */
  solUsd: number | null;
}

export interface TokenUnits {
  decimals: number;
  multiplier: number;
}

export function toTradeQuote(order: JupiterOrder, side: TradeSide, asset: TokenUnits, orderProblem: TradeErrorKind | null): TradeQuote {
  const usdc = (raw: string) => fromRaw(raw, USDC_DECIMALS);
  const shares = (raw: string) => fromRaw(raw, asset.decimals, asset.multiplier);
  const usd = side === "buy" ? usdc(order.inAmount) : usdc(order.outAmount);
  const sh = side === "buy" ? shares(order.outAmount) : shares(order.inAmount);
  return {
    side,
    usd,
    shares: sh,
    pricePerShare: sh > 0 ? usd / sh : 0,
    impactPct: Math.max(0, -(order.priceImpact ?? 0)),
    minReceived: side === "buy" ? shares(order.otherAmountThreshold) : usdc(order.otherAmountThreshold),
    slippageBps: order.slippageBps,
    feeBps: order.feeBps,
    requestId: order.requestId,
    built: order.transaction
      ? {
          transaction: order.transaction,
          cost: {
            signatureLamports: order.signatureFeeLamports,
            priorityLamports: order.prioritizationFeeLamports,
            rentLamports: order.rentFeeLamports,
          },
          gasless: order.gasless,
        }
      : null,
    problem: orderProblem,
    solUsd: null,
  };
}

export type ImpactTone = "good" | "warn" | "bad";

/** Green under 0.5%, amber 0.5–1%, red over 1%. */
export function impactTone(pct: number): ImpactTone {
  return pct < 0.5 ? "good" : pct <= 1 ? "warn" : "bad";
}

export type PriceTone = "muted" | "warn" | "bad";

/**
 * Neutral line on the buy and sell panels: the quote's price per share against the market (other issuers' average).
 * Muted under 1%, amber 1–2%, red over 2%: a trade price always includes Jupiter's fee and some price impact.
 * The official verdict stays on the asset page's fair price card.
 */
export function priceVsMarket(pricePerShare: number, marketPrice: number | null | undefined): { text: string; tone: PriceTone } | null {
  if (!marketPrice || !(pricePerShare > 0)) return null;
  const diff = ((pricePerShare - marketPrice) / marketPrice) * 100;
  const abs = Math.abs(diff);
  const text = abs < 0.05 ? "Your price: same as market" : `Your price: ${abs.toFixed(1)}% ${diff > 0 ? "above" : "below"} market`;
  return { text, tone: abs < 1 ? "muted" : abs <= 2 ? "warn" : "bad" };
}

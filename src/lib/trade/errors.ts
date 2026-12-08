/** Every way a trade can fail, in the words users see. Raw errors are only logged on the server. */
export type TradeErrorKind =
  | "slippage"
  | "expired"
  | "rejected"
  | "insufficient_funds"
  | "insufficient_sol"
  | "congestion"
  | "busy"
  | "unknown";

export const TRADE_ERROR_COPY: Record<TradeErrorKind, { title: string; body: string }> = {
  slippage: {
    title: "The price moved",
    body: "The price changed more than your max slippage before the trade went through, so nothing was swapped. Try again, or allow 1% slippage.",
  },
  expired: { title: "The quote expired", body: "It took too long to send. Get a fresh quote and try again." },
  rejected: { title: "You cancelled", body: "The request was declined in your wallet. Nothing was sent." },
  insufficient_funds: { title: "Not enough funds", body: "Your balance is too low for this trade now. Check it and try a smaller amount." },
  insufficient_sol: { title: "Not enough SOL for fees", body: "Your wallet has too little SOL for this trade's network costs, so nothing was swapped. The first buy of a new asset needs the most. Top up to at least 0.01 SOL on Add money, then try again." },
  congestion: { title: "Solana is busy", body: "The trade didn't go through in time and nothing was swapped. Try again in a moment." },
  busy: { title: "Too many requests", body: "We're getting a lot of requests right now. Try again in a few seconds." },
  unknown: { title: "The trade didn't go through", body: "Something went wrong on the way. Nothing was swapped. Try again." },
};

/**
 * GET /order sets errorCode when it can't build the transaction (matched with the router):
 * aggregators: 1 insufficient funds, 2 insufficient SOL for gas, 3 below the gasless minimum (the wallet has too
 * little SOL and the trade is too small for Jupiter to pay the fees, so it's the same fix: add SOL).
 */
export function orderErrorKind(errorCode: number | undefined): TradeErrorKind | null {
  if (errorCode === undefined) return null;
  if (errorCode === 1) return "insufficient_funds";
  if (errorCode === 2 || errorCode === 3) return "insufficient_sol";
  return "unknown";
}

/**
 * POST /execute failures. Jupiter's docs list the codes but not how a slippage failure reads, so the program
 * error is matched too: Jupiter's swap program fails with custom error 6001 (0x1771, SlippageToleranceExceeded),
 * as seen in real failed swaps on chain (tests/fixtures/tx-jupiter-slippage-failed.json).
 */
export function executeErrorKind(code: number | undefined, error: string | undefined): TradeErrorKind {
  const text = error ?? "";
  if (/0x1771|\b6001\b|slippage/i.test(text)) return "slippage";
  if (/insufficient lamports|insufficient funds for fee|insufficient funds for rent/i.test(text)) return "insufficient_sol";
  if (/insufficient funds|0x1\b/i.test(text)) return "insufficient_funds";
  if (code === -1 || code === -1004 || code === -1005 || code === -2003 || /expired|blockhash not found/i.test(text)) {
    return "expired";
  }
  if (code === -1000 || code === -2000) return "congestion";
  return "unknown";
}

/** Wallet "user rejected" errors: Privy and wallet-standard wallets (Phantom, Solflare) use these messages / EIP-1193 4001. */
export function isUserRejection(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const { message, code } = err as { message?: unknown; code?: unknown };
  return code === 4001 || (typeof message === "string" && /reject|denied|cancel/i.test(message));
}

/** Trading rules for the beta. Every limit and fee lives here. */
export const TRADE_LIMITS = { minUsd: 0.5, maxUsd: 500 } as const;

/** owó's own fee. 0 during beta; Jupiter's per-pair fee (0.1% for USDC/xStocks) is separate and already in the quote. */
export const PLATFORM_FEE_BPS = 0;

export const SLIPPAGE_OPTIONS_BPS = [50, 100] as const;
export type SlippageBps = (typeof SLIPPAGE_OPTIONS_BPS)[number];
export const DEFAULT_SLIPPAGE_BPS: SlippageBps = 50;

/** Small on purpose: people test with small balances. */
export const BUY_PRESETS_USD = [1, 5, 10, 25] as const;
export const SELL_PERCENTS = [25, 50, 75, 100] as const;

export const QUOTE_REFRESH_MS = 10_000;
/** A built order older than this is rebuilt (and shown again) before signing. */
export const ORDER_MAX_AGE_MS = 25_000;

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000;
/**
 * Under 0.01 SOL Jupiter may switch a trade to its "gasless" mode (developers.jup.ag/docs/swap/advanced/gasless), which it
 * can't build with our fixed slippage (and which cost 9.3% on a $1 buy). Seen 8 Dec 2026 on first buys of an asset: 0.0042
 * SOL refused, 0.0088 fine. So 0.01 is what we tell people to have; whether a trade is blocked is Jupiter's answer.
 */
export const SAFE_SOL_LAMPORTS = 10_000_000;

/**
 * Lamport costs, measured on mainnet on 3 Dec 2026 with getMinimumBalanceForRentExemption
 * (rent rates are lower than the long-quoted 890,880 / 2,039,280).
 */
export const LAMPORTS = {
  signature: 5_000,
  /** Used until an order is built; built orders carry Jupiter's exact priority fee (seen: 1,473 to 127,785). */
  priorityEstimate: 150_000,
  /** A wallet can't drop below the rent-exempt minimum for a 0-byte account. */
  walletReserve: 650_240,
  /** xStock Token-2022 account: 179 bytes (ImmutableOwner, PausableAccount, TransferHookAccount). Jupiter's estimate (165 bytes) is lower. */
  xstockAccountRent: 1_559_560,
  /** Plain SPL token account (USDC), 165 bytes. */
  splAccountRent: 1_488_440,
} as const;


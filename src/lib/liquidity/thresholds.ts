/** Liquidity labels, by total USD liquidity of the top pools on Solana. */
export const LIQUIDITY_THRESHOLDS_USD = {
  deepAbove: 1_000_000, // over $1M: Deep
  okayFrom: 100_000, // $100k to $1M: Okay; under $100k: Thin
  hideBelow: 50_000, // under $50k: not listed on Explore and can't be bought (held ones still show and can be sold)
} as const;

/** How many of the largest pools (by reserve) count towards the total. */
export const TOP_POOLS_COUNTED = 5;

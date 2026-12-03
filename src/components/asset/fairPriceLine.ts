import type { FairPriceStatus } from "@/lib/fairprice/check";

/** One-line fair price summary for the buy panel. Same verdicts as the card. */
export const FAIR_PRICE_LINE: Record<FairPriceStatus, { text: string; ink: string }> = {
  passed: { text: "Check passed", ink: "text-brand" },
  small_premium: { text: "Small premium", ink: "text-warn-ink" },
  small_discount: { text: "Small discount", ink: "text-warn-ink" },
  off: { text: "Price is off", ink: "text-down" },
  unverified: { text: "Can't verify", ink: "text-muted" },
};

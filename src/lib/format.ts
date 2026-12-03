const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

const DASH = "–";

export const formatUsd = (n: number | null | undefined) => (n == null ? DASH : usd.format(n));
export const formatUsdCompact = (n: number | null | undefined) => (n == null ? DASH : usdCompact.format(n));
export const formatNgn = (n: number | null | undefined) => (n == null ? DASH : ngn.format(n));

/** "+1.23%" / "−1.23%" with a real minus sign. */
export const formatPct = (n: number, digits = 2) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}%`;

export type DisplayCurrency = "USD" | "NGN";

export const formatMoney = (n: number | null | undefined, currency: DisplayCurrency) =>
  currency === "NGN" ? formatNgn(n) : formatUsd(n);

const twoDp = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const smallShares = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });

/** "1.31 shares", "0.00421 shares", "420.00 USDC". Dollars always show cents. */
export function formatHolding(amount: number, kind: "stock" | "etf" | "commodity" | "cash", ticker: string): string {
  if (kind === "cash") return `${twoDp.format(amount)} ${ticker}`;
  return `${amount >= 1 ? twoDp.format(amount) : smallShares.format(amount)} shares`;
}

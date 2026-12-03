const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

const DASH = "–";

export const formatUsd = (n: number | null | undefined) => (n == null ? DASH : usd.format(n));
export const formatUsdCompact = (n: number | null | undefined) => (n == null ? DASH : usdCompact.format(n));
export const formatNgn = (n: number | null | undefined) => (n == null ? DASH : ngn.format(n));

/** "+1.23%" / "−1.23%" with a real minus sign. */
export const formatPct = (n: number, digits = 2) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}%`;

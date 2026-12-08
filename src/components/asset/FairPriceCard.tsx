import type { FairPriceStatus } from "@/lib/fairprice/check";
import type { FairPrice, ReferenceMethod } from "@/lib/fairprice/service";
import { formatUsd } from "@/lib/format";
import { Explain } from "@/components/ui/Explain";

const COPY: Record<FairPriceStatus, { title: string; card: string; titleInk: string }> = {
  passed: { title: "Fair price check passed", card: "border-brand-line bg-brand-soft", titleInk: "text-brand-deep" },
  small_premium: { title: "Small premium", card: "border-warn-line bg-warn-bg", titleInk: "text-warn-ink" },
  small_discount: { title: "Small discount", card: "border-warn-line bg-warn-bg", titleInk: "text-warn-ink" },
  off: { title: "Price is off right now", card: "border-[#F2CFC6] bg-down-soft", titleInk: "text-down" },
  unverified: { title: "Can't verify price right now", card: "border-line bg-surface", titleInk: "text-ink" },
};

/** The verdict in a few words, for lists. */
export const fairPriceTitle = (f: FairPrice) => (f.noReference ? "No independent price reference" : COPY[f.result.status].title);

const REFERENCE_LABEL: Record<ReferenceMethod, string> = {
  other_issuers: "Other issuers' average",
  all_issuers: "Market average across issuers",
};

/** "0.2% above" / "0.04% below" / "same as". Two decimals when it would otherwise round to 0.0. */
export function describeDiff(diffPct: number | null): string | null {
  if (diffPct === null) return null;
  const abs = Math.abs(diffPct);
  if (abs === 0) return "same as market average";
  return `${abs.toFixed(abs < 0.1 ? 2 : 1)}% ${diffPct > 0 ? "above" : "below"}`;
}

function ShieldCheck() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function Alert() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5v.01" />
    </svg>
  );
}

export function FairPriceCard({
  fairPrice,
  marketOpen,
  side = "buy",
}: {
  fairPrice: FairPrice | null;
  marketOpen: boolean | null;
  /** On the sell screen the checked price is what you get, not what you pay. */
  side?: "buy" | "sell";
}) {
  if (!fairPrice) return <div className="h-24 animate-pulse rounded-card bg-line" aria-hidden="true" />;

  const { result, xstock, reference } = fairPrice;
  if (fairPrice.noReference) {
    return (
      <section aria-label="Fair price check" className="rounded-2xl border border-line bg-surface px-[18px] py-4">
        <h2 className="font-semibold">
          No independent price reference for this stock
          <Explain topic="fairprice" />
        </h2>
      </section>
    );
  }
  const copy = COPY[result.status];
  const diff = describeDiff(result.diffPct);
  const numbers =
    xstock.priceUsd !== null && reference?.priceUsd != null
      ? `${side === "buy" ? "You pay" : "You get"} ${formatUsd(xstock.priceUsd)} · ${REFERENCE_LABEL[reference.method]} ${formatUsd(reference.priceUsd)} · ${diff}`
      : null;

  return (
    <section aria-label="Fair price check" className={`rounded-2xl border px-[18px] py-4 ${copy.card}`}>
      <div className={`flex items-center gap-2 font-semibold ${copy.titleInk}`}>
        {result.status === "passed" ? <ShieldCheck /> : <Alert />}
        <h2>
          {copy.title}
          <Explain topic="fairprice" />
        </h2>
      </div>
      {result.status === "off" && (
        <p className="mt-1 text-sm text-ink">
          This price is far from the market average. Consider waiting before you {side}.
        </p>
      )}
      {result.status === "unverified" && (
        <p className="mt-1 text-sm text-muted">We couldn&apos;t get the market average to compare against.</p>
      )}
      {numbers && <p className="mt-2 text-xs text-muted tabular-nums">{numbers}</p>}
      {marketOpen === false && (
        <p className="mt-1 text-xs text-muted">US market closed. Prices can drift until it reopens.</p>
      )}
    </section>
  );
}

import Link from "next/link";
import { AssetTile } from "@/components/asset/AssetTile";
import { formatHolding, formatMoney, formatPct, formatUsd, type DisplayCurrency } from "@/lib/format";
import type { Holding } from "@/lib/portfolio/value";
import type { Dividends } from "./useDividends";

const sinceFmt = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

/** "Dividends $0.12 reinvested" under a holding that has dividend tracking. */
function DividendLine({ usd }: { usd: number | undefined }) {
  if (usd === undefined) return null;
  return <span className="block text-xs text-subtle tabular-nums">Dividends {formatUsd(usd)} reinvested</span>;
}

/** 1-decimal 24h change; anything that rounds to zero is a neutral "0.0%" (as in the design), not "−0.0%" in red. */
function change(pct: number | null): { text: string; ink: string } {
  if (pct === null) return { text: "–", ink: "text-muted" };
  if (Math.abs(pct) < 0.05) return { text: "0.0%", ink: "text-muted" };
  return { text: formatPct(pct, 1), ink: pct > 0 ? "text-brand" : "text-down" };
}

/** Phones: rows instead of the design's sideways-scrolling table. */
function HoldingsRows({ holdings, currency, dividends }: { holdings: Holding[]; currency: DisplayCurrency; dividends: Dividends | null }) {
  return (
    <ul className="border-t border-line-soft md:hidden">
      {holdings.map((h) => {
        const pct = h.asset.quote.change24hPct;
        return (
          <li key={h.asset.id} className="border-b border-line-soft last:border-b-0">
            <Link href={`/asset/${h.asset.id}`} className="flex min-h-[61px] items-center gap-3 px-4 py-2.5 hover:bg-hover">
              <AssetTile asset={h.asset} size="row" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-medium">{h.asset.name}</span>
                <span className="text-xs text-subtle tabular-nums">{formatHolding(h.amount, h.asset.kind, h.asset.ticker)}</span>
                <DividendLine usd={dividends?.usd[h.asset.id]} />
              </span>
              <span className="flex flex-col items-end gap-0.5 tabular-nums">
                <span className="text-sm font-semibold">
                  {formatMoney(currency === "NGN" ? h.valueNgn : h.valueUsd, currency)}
                </span>
                <span className={`text-xs font-medium ${change(pct).ink}`}>{change(pct).text}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const TH = "border-b border-line-soft px-[11px] py-2 font-normal first:pl-[22px] last:pr-[22px]";
const TD = "border-b border-line-soft px-[11px] py-3 first:pl-[22px] last:pr-[22px]";

/** Desktop table (Owo App.dc.html). "24h" instead of the design's "Return": we don't know what was paid. */
function HoldingsTable({ holdings, dividends }: { holdings: Holding[]; dividends: Dividends | null }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[620px] border-collapse text-sm">
        <thead>
          <tr className="text-left font-mono text-[11px] tracking-[0.04em] text-subtle uppercase">
            <th scope="col" className={TH}>Asset</th>
            <th scope="col" className={TH}>Amount</th>
            <th scope="col" className={TH}>Price</th>
            <th scope="col" className={TH}>Value</th>
            <th scope="col" className={`${TH} text-right`}>24h</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {holdings.map((h) => {
            const pct = h.asset.quote.change24hPct;
            return (
              <tr key={h.asset.id} className="hover:bg-hover">
                <td className={TD}>
                  <Link href={`/asset/${h.asset.id}`} className="flex items-center gap-3">
                    <AssetTile asset={h.asset} size="sm" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{h.asset.name}</span>
                      <span className="font-mono text-[11px] text-subtle">{h.asset.ticker}</span>
                    </span>
                  </Link>
                </td>
                <td className={`${TD} text-muted`}>
                  {formatHolding(h.amount, h.asset.kind, h.asset.ticker)}
                  <DividendLine usd={dividends?.usd[h.asset.id]} />
                </td>
                <td className={TD}>{formatMoney(h.asset.quote.priceUsd, "USD")}</td>
                <td className={`${TD} font-semibold`}>{formatMoney(h.valueUsd, "USD")}</td>
                <td className={`${TD} text-right font-medium ${change(pct).ink}`}>{change(pct).text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const CARD = "overflow-hidden rounded-card border border-line bg-surface";

export function HoldingsList({ holdings, currency, dividends = null }: { holdings: Holding[]; currency: DisplayCurrency; dividends?: Dividends | null }) {
  const onlyCash = holdings.every((h) => h.asset.kind === "cash");
  return (
    <section aria-labelledby="holdings-heading" className={CARD}>
      <h2 id="holdings-heading" className="px-4 pt-5 pb-3 text-lg font-semibold tracking-[-0.02em] md:px-[22px]">
        Your holdings
      </h2>
      {dividends && (
        <p className="-mt-1 px-4 pb-3 text-xs text-muted md:px-[22px]">
          Dividends earned: <strong className="text-ink">{formatUsd(dividends.totalUsd)}</strong> (reinvested as extra shares), tracked
          on this device since {sinceFmt.format(dividends.since)}. Earlier dividends aren&apos;t included: the chain doesn&apos;t keep
          that history.
        </p>
      )}
      <HoldingsRows holdings={holdings} currency={currency} dividends={dividends} />
      <HoldingsTable holdings={holdings} dividends={dividends} />
      {onlyCash && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-[22px]">
          <span className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold">You only hold dollars so far</span>
            <span className="text-[13px] text-muted">Pick a stock, fund or gold and start from $1.</span>
          </span>
          <Link href="/explore" className="flex h-[38px] items-center rounded-[10px] bg-ink px-4 text-sm font-semibold text-surface hover:bg-brand">
            Explore assets
          </Link>
        </div>
      )}
    </section>
  );
}

// "Where your money is" (Owo App.dc.html), grouped by kind from the priced holdings.
const GROUPS: { kind: Holding["asset"]["kind"]; label: string; color: string }[] = [
  { kind: "stock", label: "Stocks", color: "#0E6B45" },
  { kind: "etf", label: "ETFs", color: "#1F3A8A" },
  { kind: "commodity", label: "Gold", color: "#C9A227" },
  { kind: "cash", label: "Cash", color: "#B9BDB8" },
];

export function Allocation({ holdings }: { holdings: Holding[] }) {
  const total = holdings.reduce((t, h) => t + (h.valueUsd ?? 0), 0);
  if (total <= 0) return null;
  const parts = GROUPS.map((g) => ({
    ...g,
    share: holdings.filter((h) => h.asset.kind === g.kind).reduce((t, h) => t + (h.valueUsd ?? 0), 0) / total,
  })).filter((g) => g.share > 0.00005);
  return (
    <section aria-labelledby="alloc-heading" className={`${CARD} flex flex-col gap-3.5 px-4 py-5 md:px-[22px]`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="alloc-heading" className="text-lg font-semibold tracking-[-0.02em]">
          Where your money is
        </h2>
        <span className="font-mono text-xs text-subtle">
          {holdings.length} {holdings.length === 1 ? "holding" : "holdings"}
        </span>
      </div>
      <div className="flex h-3 gap-[3px]" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.kind} className="h-full min-w-1 rounded-[3px]" style={{ flex: `${p.share} 1 0px`, background: p.color }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-[22px] gap-y-2">
        {parts.map((p) => (
          <li key={p.kind} className="flex items-center gap-2 text-[13px]">
            <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: p.color }} />
            <span className="text-ink-2">{p.label}</span>
            <span className="font-semibold tabular-nums">{Math.round(p.share * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EmptyPortfolio({ onAddMoney }: { onAddMoney: () => void }) {
  return (
    <section className="rounded-card border border-line bg-surface px-5 py-8 text-center">
      <h2 className="text-lg font-semibold tracking-[-0.02em]">Your portfolio is empty</h2>
      <p className="mt-1 text-sm text-muted">Add dollars to get started.</p>
      <button type="button" onClick={onAddMoney} className="mt-4 min-h-12 rounded-button bg-ink px-6 font-semibold text-surface">
        Add money
      </button>
    </section>
  );
}

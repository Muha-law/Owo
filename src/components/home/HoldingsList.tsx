import Link from "next/link";
import { AssetTile } from "@/components/asset/AssetTile";
import { formatHolding, formatMoney, formatPct, type DisplayCurrency } from "@/lib/format";
import type { Holding } from "@/lib/portfolio/value";

/** 1-decimal 24h change; anything that rounds to zero is a neutral "0.0%" (as in the design), not "−0.0%" in red. */
function change(pct: number | null): { text: string; ink: string } {
  if (pct === null) return { text: "–", ink: "text-muted" };
  if (Math.abs(pct) < 0.05) return { text: "0.0%", ink: "text-muted" };
  return { text: formatPct(pct, 1), ink: pct > 0 ? "text-brand" : "text-down" };
}

/** Mobile list (Home.dc.html): no card, rows divided by lines. */
function HoldingsRows({ holdings, currency }: { holdings: Holding[]; currency: DisplayCurrency }) {
  return (
    <ul className="md:hidden">
      {holdings.map((h) => {
        const pct = h.asset.quote.change24hPct;
        return (
          <li key={h.asset.id} className="border-b border-line">
            <Link href={`/asset/${h.asset.id}`} className="flex min-h-[61px] items-center gap-3 py-2.5">
              <AssetTile tile={h.asset.tile} size="row" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-semibold">{h.asset.name}</span>
                <span className="text-xs text-muted tabular-nums">{formatHolding(h.amount, h.asset.kind, h.asset.ticker)}</span>
              </span>
              <span className="flex flex-col items-end gap-0.5 tabular-nums">
                <span className="text-[15px] font-semibold">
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

const TH = "border-b border-line py-2 font-medium";
const TD = "border-b border-[#EEF0EC] py-3";

/** Desktop table (Desktop.dc.html). "24h" instead of the mock's "Return": we don't know what was paid. */
function HoldingsTable({ holdings }: { holdings: Holding[] }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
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
              <tr key={h.asset.id}>
                <td className={TD}>
                  <Link href={`/asset/${h.asset.id}`} className="flex items-center gap-2.5 font-semibold hover:underline">
                    <AssetTile tile={h.asset.tile} size="sm" />
                    {h.asset.name}
                  </Link>
                </td>
                <td className={`${TD} text-muted`}>{formatHolding(h.amount, h.asset.kind, h.asset.ticker)}</td>
                <td className={TD}>{formatMoney(h.asset.quote.priceUsd, "USD")}</td>
                <td className={`${TD} font-semibold`}>{formatMoney(h.valueUsd, "USD")}</td>
                <td className={`${TD} text-right font-semibold ${change(pct).ink}`}>{change(pct).text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HoldingsList({ holdings, currency }: { holdings: Holding[]; currency: DisplayCurrency }) {
  return (
    <section aria-labelledby="holdings-heading" className="flex flex-col md:rounded-[20px] md:border md:border-line md:bg-surface md:px-5 md:pt-2 md:pb-3">
      <h2 id="holdings-heading" className="pb-1.5 font-display text-[17px] font-bold md:py-3">
        Your holdings
      </h2>
      <HoldingsRows holdings={holdings} currency={currency} />
      <HoldingsTable holdings={holdings} />
    </section>
  );
}

export function EmptyPortfolio({ onAddMoney }: { onAddMoney: () => void }) {
  return (
    <section className="rounded-[20px] border border-line bg-surface px-5 py-8 text-center">
      <h2 className="font-display text-[17px] font-bold">Your portfolio is empty</h2>
      <p className="mt-1 text-sm text-muted">Add dollars to get started.</p>
      <button type="button" onClick={onAddMoney} className="mt-4 min-h-12 rounded-button bg-ink px-6 font-semibold text-surface">
        Add money
      </button>
    </section>
  );
}

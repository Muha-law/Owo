"use client";

import { useState } from "react";
import type { Asset } from "@/lib/assets/registry";
import type { Quote } from "@/lib/assets/quotes";
import type { FairPrice } from "@/lib/fairprice/service";
import { formatNgn } from "@/lib/format";
import { buyLabel, useSession } from "@/components/auth/session";
import { FAIR_PRICE_LINE } from "./fairPriceLine";

const PRESETS = [10, 25, 50, 100];

const units = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });

export function BuyPanel({
  asset,
  quote,
  fairPrice,
}: {
  asset: Asset;
  quote: Quote | null;
  fairPrice: FairPrice | null;
}) {
  const session = useSession();
  const [amount, setAmount] = useState("25");
  const usd = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(usd) && usd > 0;

  // NGN per USD as CoinGecko prices this asset in both currencies.
  const ngnPerUsd = quote?.priceUsd && quote.priceNgn ? quote.priceNgn / quote.priceUsd : null;
  const ngn = valid && ngnPerUsd ? usd * ngnPerUsd : null;
  const share = valid && quote?.priceUsd ? usd / quote.priceUsd : null;
  const line = fairPrice ? FAIR_PRICE_LINE[fairPrice.result.status] : null;

  return (
    <section aria-label={`Buy ${asset.name}`} className="rounded-card border border-line bg-surface p-5">
      <h2 className="font-display text-lg font-bold">Buy {asset.name}</h2>

      <label className="mt-4 block">
        <span className="text-sm text-muted">Amount in USD</span>
        <span className="mt-1 flex h-14 items-center rounded-button border border-line px-4 focus-within:border-brand">
          <span className="font-display text-2xl font-extrabold text-muted" aria-hidden="true">
            $
          </span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            className="ml-1 w-full bg-transparent font-display text-2xl font-extrabold outline-none tabular-nums"
            aria-describedby="buy-estimate"
          />
        </span>
      </label>

      <div className="mt-3 flex gap-2" role="group" aria-label="Preset amounts">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={usd === p}
            onClick={() => setAmount(String(p))}
            className="min-h-11 flex-1 rounded-chip border border-line text-sm font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
          >
            ${p}
          </button>
        ))}
      </div>

      <dl id="buy-estimate" className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">In naira</dt>
          <dd className="font-semibold tabular-nums">{ngn === null ? "–" : `≈ ${formatNgn(ngn)}`}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">You get</dt>
          <dd className="font-semibold tabular-nums">
            {share === null ? "–" : `≈ ${units.format(share)} ${asset.ticker}`}
          </dd>
        </div>
        {line && (
          <div className="flex justify-between">
            <dt className="text-muted">Fair price</dt>
            <dd className={`font-semibold ${line.ink}`}>{line.text}</dd>
          </div>
        )}
      </dl>

      <button
        type="button"
        disabled
        className="mt-5 min-h-12 w-full rounded-button bg-ink font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
      >
        {buyLabel(session)}
      </button>
      <p className="mt-2 text-center text-xs text-muted">
        Estimate at the live price. Exact price impact is shown before you confirm a buy.
      </p>
    </section>
  );
}

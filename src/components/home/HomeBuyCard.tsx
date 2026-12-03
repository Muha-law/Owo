"use client";

import { useEffect, useState } from "react";
import { AssetTile } from "@/components/asset/AssetTile";
import { FAIR_PRICE_LINE } from "@/components/asset/fairPriceLine";
import { buyLabel, useSession } from "@/components/auth/session";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { FairPrice } from "@/lib/fairprice/service";
import { formatNgn, formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";

const PRESETS = [10, 25, 50, 100];
const shares = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0B6B45" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

/** Desktop quick buy (Desktop.dc.html). Disabled until buying ships; estimates use the live quote. */
export function HomeBuyCard({ asset }: { asset: AssetWithQuote }) {
  const session = useSession();
  const [amount, setAmount] = useState("50");
  const [fairPrice, setFairPrice] = useState<FairPrice | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJson<FairPrice>(`/api/assets/${asset.id}/fairprice`).then((f) => !cancelled && setFairPrice(f));
    return () => {
      cancelled = true;
    };
  }, [asset.id]);

  const usd = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(usd) && usd > 0;
  const { priceUsd, priceNgn } = asset.quote;
  const ngn = valid && priceUsd && priceNgn ? (usd * priceNgn) / priceUsd : null;
  const units = valid && priceUsd ? usd / priceUsd : null;
  const line = fairPrice ? FAIR_PRICE_LINE[fairPrice.result.status] : null;

  return (
    <section aria-label={`Buy ${asset.name}`} className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-surface p-5">
      <div className="flex items-center gap-2.5">
        <AssetTile tile={asset.tile} size="sm" />
        <span className="flex flex-col">
          <span className="text-[15px] font-semibold">Buy {asset.name}</span>
          <span className="text-xs text-muted tabular-nums">{formatUsd(priceUsd)} per share</span>
        </span>
      </div>

      <label className="flex flex-col items-center gap-1 py-1.5">
        <span className="sr-only">Amount in US dollars</span>
        <span className="flex items-baseline justify-center font-display text-[40px] font-extrabold tracking-[-1px]">
          <span aria-hidden="true">$</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            style={{ width: `${Math.max(amount.length, 1)}ch` }}
            className="bg-transparent tabular-nums outline-none focus-visible:underline"
          />
        </span>
        <span className="text-[13px] text-muted tabular-nums">
          {ngn === null ? "–" : `≈ ${formatNgn(ngn)}`} · {units === null ? "–" : `${shares.format(units)} shares`}
        </span>
      </label>

      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Preset amounts">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={usd === p}
            onClick={() => setAmount(String(p))}
            className="h-9 rounded-[10px] border border-line text-[13px] font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
          >
            ${p}
          </button>
        ))}
      </div>

      {line && (
        <p className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-2.5 text-xs text-[#3E5A4B]">
          <ShieldIcon />
          Fair price: <span className={`font-semibold ${line.ink}`}>{line.text.toLowerCase()}</span>
        </p>
      )}

      <button
        type="button"
        disabled
        className="h-[50px] rounded-button bg-ink text-[15px] font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-60"
      >
        {buyLabel(session)}
      </button>
      <span className="text-center text-[11px] text-muted">Prices by CoinGecko</span>
    </section>
  );
}

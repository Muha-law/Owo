"use client";

import { useState } from "react";
import type { AssetDetail } from "@/lib/assets/detail";
import { formatUsd, formatUsdCompact } from "@/lib/format";
import { shortAddress } from "@/lib/solana/address";
import { excerpt } from "@/lib/text/description";
import { DividendsExplained } from "@/components/home/HoldingsList";
import { InfoTip } from "@/components/ui/InfoTip";
import { launchDividendPct } from "@/lib/dividends/track";
import { CopyButton } from "@/components/ui/CopyButton";

const LABEL_STYLE = {
  Deep: "bg-brand-soft text-brand",
  Okay: "bg-warn-bg text-warn-ink",
  Thin: "bg-down-soft text-down",
} as const;

// Facts strip from Owo App.dc.html: mono labels, cells divided by lines.
function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-line-soft px-[18px] py-4 [&:not(:last-child)]:border-b md:[&:not(:last-child)]:border-r md:[&:not(:last-child)]:border-b-0">
      <dt className="font-mono text-[11px] tracking-[0.04em] text-subtle uppercase">{label}</dt>
      <dd className="text-[15px] font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const short = excerpt(text);
  return (
    <section aria-labelledby="about-heading" className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-[18px]">
      <h2 id="about-heading" className="text-[15px] font-semibold tracking-[-0.015em]">
        About
      </h2>
      <p className="text-sm leading-relaxed whitespace-pre-line text-ink-2">{open ? text : short.text}</p>
      {short.truncated && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="min-h-11 self-start text-sm font-semibold text-brand underline-offset-4 hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </section>
  );
}

export function AssetDetails({
  detail,
  mint,
  multiplier = null,
  issuerUrl = null,
}: {
  detail: AssetDetail | null;
  mint: string;
  multiplier?: number | null;
  /** The issuer's own page for this token, to check it's genuine. */
  issuerUrl?: string | null;
}) {
  const launch = multiplier === null ? undefined : launchDividendPct(multiplier);
  const m = detail?.market;
  const liq = detail?.liquidity;
  const showLiquidity = detail?.kind !== "cash";

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Stats
        </h2>
        <dl className="grid overflow-hidden rounded-2xl border border-line bg-surface md:grid-flow-col md:auto-cols-fr">
          <Stat label="Token market cap">{formatUsdCompact(m?.marketCapUsd)}</Stat>
          <Stat label="24h volume">{formatUsdCompact(m?.volume24hUsd)}</Stat>
          <Stat label="24h high / low">{m ? `${formatUsd(m.high24hUsd)} / ${formatUsd(m.low24hUsd)}` : "–"}</Stat>
          {showLiquidity && (
            <Stat label="Liquidity on Solana">
              {liq ? (
                <span className="flex flex-wrap items-center gap-2">
                  {formatUsdCompact(liq.totalUsd)}
                  <span
                    className={`rounded-chip px-2 py-0.5 font-sans text-xs font-semibold ${LABEL_STYLE[liq.label]}`}
                  >
                    {liq.label}
                  </span>
                </span>
              ) : (
                "–"
              )}
            </Stat>
          )}
          <Stat label="Trading">24/7</Stat>
        </dl>
        {launch !== undefined && (
          <div className="mt-2 px-1 text-xs text-subtle">
            Dividends:{" "}
            {launch === null
              ? "the token's multiplier includes a stock split, so dividends since launch can't be shown separately."
              : `+${launch.toFixed(2)}% reinvested since launch (token multiplier ${multiplier!.toFixed(4)}).`}{" "}
            <InfoTip label="How dividends are counted">
              <DividendsExplained />
            </InfoTip>
          </div>
        )}
        {showLiquidity && (
          <p className="mt-2 px-1 text-xs text-subtle">
            {liq?.topDex ? `Most liquidity on ${liq.topDex}, top ${liq.poolsCounted} pools counted. ` : ""}
            Exact price impact is shown before you confirm a buy.
          </p>
        )}
      </section>

      <div className="grid gap-3 md:grid-cols-2 md:items-start">
      {detail?.description ? <About text={detail.description} /> : null}
      <section aria-label="On Solana" className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-[18px]">
        <span className="w-full text-[15px] font-semibold tracking-[-0.015em]">On Solana</span>
        <span className="text-[13px] text-muted">Token address</span>
        <code className="font-mono text-sm" title={mint}>
          {shortAddress(mint)}
        </code>
        <span className="ml-auto flex gap-2">
          <CopyButton text={mint} what="mint address" />
          <a
            href={`https://solscan.io/token/${mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-button border border-line px-3 text-sm font-semibold"
          >
            Solscan<span className="sr-only"> (opens in a new tab)</span>
            <span aria-hidden="true">&nbsp;↗</span>
          </a>
        </span>
        {issuerUrl && (
          <span className="mt-2 flex w-full flex-col gap-1.5 border-t border-line-soft pt-3">
            <span className="text-[13px] text-muted">Check it&apos;s genuine</span>
            <a
              href={issuerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-fit items-center rounded-button border border-line px-3 text-sm font-semibold"
            >
              Issuer&apos;s page (Backed, maker of xStocks)<span className="sr-only"> (opens in a new tab)</span>
              <span aria-hidden="true">&nbsp;↗</span>
            </a>
            <span className="text-xs text-subtle">
              Backed&apos;s official page for this token, with its legal documents. It asks you to confirm a few legal points first. On
              Solscan, the token address above should show the same xStock name.
            </span>
          </span>
        )}
      </section>
      </div>
    </div>
  );
}

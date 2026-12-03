"use client";

import { useState } from "react";
import type { AssetDetail } from "@/lib/assets/detail";
import { formatUsd, formatUsdCompact } from "@/lib/format";
import { excerpt } from "@/lib/text/description";

const LABEL_STYLE = {
  Deep: "bg-brand-soft text-brand",
  Okay: "bg-warn-bg text-warn-ink",
  Thin: "bg-down-soft text-down",
} as const;

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-button border border-line bg-surface px-3 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-display font-bold tabular-nums">{children}</dd>
    </div>
  );
}

export function shortAddress(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the address stays selectable in the Solscan link.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-11 rounded-button border border-line px-3 text-sm font-semibold"
    >
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      <span className="sr-only"> mint address</span>
    </button>
  );
}

function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const short = excerpt(text);
  return (
    <section aria-labelledby="about-heading">
      <h2 id="about-heading" className="font-display text-lg font-bold">
        About
      </h2>
      <p className="mt-2 text-sm whitespace-pre-line text-muted">{open ? text : short.text}</p>
      {short.truncated && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </section>
  );
}

export function AssetDetails({ detail, mint }: { detail: AssetDetail | null; mint: string }) {
  const m = detail?.market;
  const liq = detail?.liquidity;
  const showLiquidity = detail?.kind !== "cash";

  return (
    <div className="space-y-6">
      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Stats
        </h2>
        <dl className="grid grid-cols-2 gap-2">
          <Stat label="Market cap">{formatUsdCompact(m?.marketCapUsd)}</Stat>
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
        </dl>
        {showLiquidity && (
          <p className="mt-2 text-xs text-muted">
            {liq?.topDex ? `Most liquidity on ${liq.topDex}, top ${liq.poolsCounted} pools counted. ` : ""}
            Exact price impact is shown before you confirm a buy.
          </p>
        )}
      </section>

      <section
        aria-label="On Solana"
        className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-4 py-3"
      >
        <span className="text-sm text-muted">On Solana</span>
        <code className="font-mono text-sm" title={mint}>
          {shortAddress(mint)}
        </code>
        <span className="ml-auto flex gap-2">
          <CopyButton text={mint} />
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
      </section>

      {detail?.description ? <About text={detail.description} /> : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fairPriceTitle } from "@/components/asset/FairPriceCard";
import { AuthHold } from "@/components/auth/AuthHold";
import { useSession } from "@/components/auth/session";
import { useAuthRedirect } from "@/components/auth/useAuthRedirect";
import { useRiskConsent } from "@/components/legal/useRiskConsent";
import { PageHeader } from "@/components/layout/PageHeader";
import { feeLine, Row } from "@/components/trade/TradeForm";
import type { WalletBalances } from "@/components/trade/useTrade";
import type { EarnSummary } from "@/lib/earn/lend";
import type { FairPrice } from "@/lib/fairprice/service";
import { formatUsd } from "@/lib/format";
import { getJson } from "@/lib/getJson";
import { EARN, planSplit, type LegRecord } from "@/lib/payday/split";
import { pollWhileVisible } from "@/lib/poll";
import { estimateSolCost, solProblem, type SolCost } from "@/lib/trade/amounts";
import { DEFAULT_SLIPPAGE_BPS, LAMPORTS, SAFE_SOL_LAMPORTS } from "@/lib/trade/config";
import { TRADE_ERROR_COPY } from "@/lib/trade/errors";
import type { TradeQuote } from "@/lib/trade/quote";
import { runLeg } from "./runLeg";
import { useDestinations } from "./SplitRuleForm";
import { usePayday } from "./usePayday";

/** Every leg refreshes together: 20 s keeps 6 quotes plus the final builds inside the quote route's 30 a minute. */
const QUOTES_EVERY_MS = 20_000;
const sharesFmt = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });
const usdOf = (raw: string) => Number(raw) / 1e6;
const STATUS: Record<LegRecord["status"], string> = {
  success: "Done",
  failed: "Didn't go through",
  pending: "Not confirmed: check Activity",
  started: "Not confirmed: check Activity", // the page closed before the result came back
};
const CARD = "rounded-card border border-line bg-surface p-4 text-sm";

/** "Apply your split" for one paid request: live quotes, one confirm, then each leg signed and sent in turn. */
export function SplitView({ id }: { id: string }) {
  const holding = useAuthRedirect();
  const session = useSession();
  const { address } = session;
  const consent = useRiskConsent();
  const names = useDestinations();
  const { data, failed, reload, call } = usePayday(!holding);
  const request = data?.requests.find((r) => r.id === id);
  const rule = request?.split?.rule ?? data?.rule ?? null; // fixed for this payment once its first leg has run
  const legs = request?.paid && rule ? planSplit(request.paid.usd, rule) : [];
  const todo = legs.filter((l) => !l.skipped && !request?.split?.legs[l.to]);

  const [running, setRunning] = useState<string | null>(null);
  const [ended, setEnded] = useState<Record<string, { record: Pick<LegRecord, "status" | "signature"> | null; message: string | null }>>({});
  const [armed, setArmed] = useState(false); // "Apply anyway" needs a second tap
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false; // leaving the page stops before the next leg
    };
  }, []);

  const [wallet, setWallet] = useState<WalletBalances | null>(null);
  const [earn, setEarn] = useState<EarnSummary | null>(null);
  useEffect(() => {
    if (!address || running) return;
    let live = true;
    void getJson<WalletBalances>(`/api/wallet/${address}/balances`).then((w) => live && w && setWallet(w));
    void getJson<EarnSummary>(`/api/earn?address=${address}`).then((e) => live && setEarn(e));
    return () => {
      live = false;
    };
  }, [address, running]);

  const buys = todo.filter((l) => l.to !== EARN);
  // Low on SOL and a first buy of this asset: Jupiter may refuse to build it, so ask with the wallet, before the confirm.
  const askAs = (to: string) => (address && wallet && wallet.solLamports < SAFE_SOL_LAMPORTS && !wallet.accounts.includes(to) ? address : "");
  const buyKey = JSON.stringify(wallet ? buys.map((l) => [l.to, l.raw, askAs(l.to)]) : []);
  // Keyed by asset, amount and wallet, so a changed split never shows or confirms an old quote. null: no answer.
  const [quotes, setQuotes] = useState<Record<string, TradeQuote | null>>({});
  const [fair, setFair] = useState<Record<string, FairPrice | null>>({});
  const quoteOf = (l: { to: string; raw: string }) => quotes[`${l.to}|${l.raw}|${askAs(l.to)}`];
  useEffect(() => {
    if (running) return;
    let live = true;
    const wanted = JSON.parse(buyKey) as [string, string, string][];
    const stop = pollWhileVisible(() => {
      for (const [to, raw, taker] of wanted) {
        void getJson<FairPrice>(`/api/assets/${encodeURIComponent(to)}/fairprice`).then((f) => live && setFair((all) => ({ ...all, [to]: f })));
        void getJson<TradeQuote>(`/api/trade/quote?asset=${encodeURIComponent(to)}&side=buy&amount=${raw}&slippageBps=${DEFAULT_SLIPPAGE_BPS}${taker && `&taker=${taker}`}`).then(
          (q) => live && setQuotes((all) => ({ ...all, [`${to}|${raw}|${taker}`]: q }))
        );
      }
    }, QUOTES_EVERY_MS);
    return () => {
      live = false;
      stop();
    };
  }, [buyKey, running]);

  if (holding || (!data && !failed))
    return (
      <AuthHold>
        <span className="block h-64 animate-pulse rounded-card bg-line" aria-busy="true" role="status" aria-label="Loading" />
      </AuthHold>
    );
  if (!request?.paid) return <p className="py-20 text-center text-muted">{data ? "This payment doesn't exist or isn't paid yet." : "Couldn't load this payment. Try again."}</p>;

  const needsSol = (l: { to: string; raw: string }) => quoteOf(l)?.problem === "insufficient_sol";
  const ready = todo.filter((l) => l.to === EARN || (quoteOf(l) && !needsSol(l)));
  const loading = !wallet || buys.some((l) => quoteOf(l) === undefined || fair[l.to] === undefined);
  const needed = ready.reduce((s, l) => s + BigInt(l.raw), BigInt(0));
  const cost = ready
    .map((l) => (l.to === EARN ? estimateSolCost(!earn || earn.sharesRaw === "0", LAMPORTS.splAccountRent) : estimateSolCost(!wallet?.accounts.includes(l.to))))
    .reduce<SolCost>(
      (s, c) => ({
        signatureLamports: s.signatureLamports + c.signatureLamports,
        priorityLamports: s.priorityLamports + c.priorityLamports,
        rentLamports: s.rentLamports + c.rentLamports,
      }),
      { signatureLamports: 0, priorityLamports: 0, rentLamports: 0 }
    );
  const solUsd = Object.values(quotes).find((q) => q?.solUsd)?.solUsd ?? null;
  const jupiterFee = ready.reduce((s, l) => s + (usdOf(l.raw) * (quoteOf(l)?.feeBps ?? 0)) / 10_000, 0);
  const off = ready.some((l) => fair[l.to]?.result.status === "off");
  const stays = request.paid.usd - legs.filter((l) => !l.skipped && !(todo.includes(l) && (quoteOf(l) === null || needsSol(l)))).reduce((s, l) => s + usdOf(l.raw), 0);
  const problem =
    address !== request.wallet
      ? "This payment went to a different wallet from the one you're using now."
      : wallet && BigInt(wallet.raw.usdc ?? "0") < needed
        ? `This split needs ${formatUsd(Number(needed) / 1e6)}, and you have ${formatUsd(wallet.balances.usdc ?? 0)} in dollars.`
        : wallet && ready.length
          ? solProblem(cost, wallet.solLamports, ready.some((l) => l.to !== EARN && !wallet.accounts.includes(l.to)) ? SAFE_SOL_LAMPORTS : 0)
          : null;

  /** The one confirm. Legs run one after another; cancelling in the wallet stops the rest. */
  const apply = async () => {
    if (off && !armed) return setArmed(true);
    setArmed(false);
    setEnded({});
    for (const leg of ready) {
      if (!here.current) return;
      setRunning(leg.to);
      const o = await runLeg(leg, quoteOf(leg) ?? null, {
        address: request.wallet,
        sign: session.signTransaction,
        record: (method, body) => call(`/${id}/split`, { method, body: JSON.stringify(body) }),
      });
      setEnded((all) => ({ ...all, [leg.to]: { record: o.signed ? o : null, message: o.message } }));
      if (!o.signed && o.rejected) break;
    }
    await reload();
    setRunning(null);
  };

  return (
    <div className="flex max-w-[640px] flex-col gap-5">
      <PageHeader eyebrow={`${formatUsd(request.paid.usd)} for ${request.description}`} title="Apply your split" />
      {!rule ? (
        <p className={CARD}>
          You haven&apos;t set a split yet.{" "}
          <Link href="/payday" className="font-semibold text-brand underline">
            Set it up on Payday
          </Link>
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {legs.map((l) => {
              const q = quoteOf(l);
              const f = fair[l.to];
              const record = ended[l.to]?.record ?? request.split?.legs[l.to];
              return (
                <li key={l.to} className={CARD}>
                  <p className="flex justify-between gap-3 font-semibold">
                    <span>
                      {names[l.to] ?? l.to} <span className="font-normal text-muted">{l.pct}%</span>
                    </span>
                    <span className="tabular-nums">{formatUsd(usdOf(l.raw))}</span>
                  </p>
                  {l.skipped ? (
                    <p className="mt-1 text-muted">Skipped: under the $0.50 minimum. It stays in your dollars.</p>
                  ) : running === l.to && !record ? (
                    <p role="status" className="mt-1 text-ink-2">
                      {session.embedded ? "Working on it…" : "Approve in your wallet…"}
                    </p>
                  ) : record ? (
                    <p role="status" className={`mt-1 ${record.status === "success" ? "text-brand" : "text-ink-2"}`}>
                      {STATUS[record.status]}
                      {record.signature && (
                        <>
                          {" · "}
                          <a href={`https://solscan.io/tx/${record.signature}`} target="_blank" rel="noopener noreferrer" className="underline">
                            Solscan
                          </a>
                        </>
                      )}
                    </p>
                  ) : l.to === EARN ? (
                    <p className="mt-1 text-muted">Jupiter Lend{earn && ` · ${earn.aprPercent.toFixed(2)}% a year now`}</p>
                  ) : q === undefined ? (
                    <p className="mt-1 text-muted">Getting a price…</p>
                  ) : q === null ? (
                    <p className="mt-1 text-down">No price right now, so this part is left out.</p>
                  ) : needsSol(l) ? (
                    <p className="mt-1 text-down">
                      {TRADE_ERROR_COPY.insufficient_sol.title}: this part is left out and stays in your dollars. Your first {names[l.to] ?? l.to} buy needs more SOL than your wallet has (
                      {((wallet?.solLamports ?? 0) / 1e9).toFixed(4)} SOL). Top up to at least 0.01 SOL on Add money, then come back here to finish.
                    </p>
                  ) : (
                    <>
                      <p className="mt-1 text-ink-2 tabular-nums">
                        ≈ {sharesFmt.format(q.shares)} shares at {formatUsd(q.pricePerShare)} · price impact {q.impactPct.toFixed(2)}%
                      </p>
                      <p className={`mt-0.5 ${f?.result.status === "off" ? "font-semibold text-down" : "text-muted"}`}>
                        {f ? fairPriceTitle(f) : f === null ? "Can't verify price right now" : "Checking the price…"}
                      </p>
                    </>
                  )}
                  {l.capped && <p className="mt-1 text-muted">Cut to the $500 beta maximum. The rest stays in your dollars.</p>}
                  {ended[l.to]?.message && !(needsSol(l) && !record) && <p className="mt-1 text-ink-2">{ended[l.to].message}</p>}
                </li>
              );
            })}
          </ul>
          <dl className={CARD}>
            <Row label="Stays as dollars">{formatUsd(stays)}</Row>
            {ready.length > 0 && (
              <>
                <Row label="Network fees, all parts">{feeLine(cost, solUsd, true)}</Row>
                <Row label="Jupiter fee (in the prices)">{jupiterFee > 0 && jupiterFee < 0.01 ? "< $0.01" : formatUsd(jupiterFee)}</Row>
                <Row label="owó fee">Free during beta</Row>
              </>
            )}
          </dl>
          {todo.length > 0 ? (
            <>
              {problem && !running && (
                <p role="alert" className="rounded-button bg-down-soft px-4 py-3 text-sm text-down">
                  {problem}
                </p>
              )}
              {off && !running && <p className="text-sm text-down">One of these prices is far from the market average. Consider waiting.</p>}
              {consent.box}
              <button
                type="button"
                disabled={!consent.ok || !!running || loading || !!problem || !ready.length || !session.canSign}
                onClick={() => void apply()}
                className={`h-12 rounded-button font-semibold text-surface disabled:opacity-50 ${off ? "bg-down" : "bg-ink"}`}
              >
                {running
                  ? "Applying… keep this page open"
                  : !session.canSign
                    ? "Connecting your wallet…"
                    : loading
                      ? "Getting prices…"
                      : armed
                        ? "Tap again to confirm"
                        : !ready.length
                          ? "Nothing can run right now"
                          : off
                            ? "Apply anyway"
                            : `Confirm: move ${formatUsd(Number(needed) / 1e6)}`}
              </button>
              <p className="text-center text-xs text-muted">
                One tap runs each part in turn{session.embedded ? "" : "; your wallet asks you to approve each one"}. If a price gets more than 0.5% worse before its turn, that part
                isn&apos;t bought. After that, max slippage is 0.5%.
              </p>
            </>
          ) : (
            <p role="status" className="text-sm text-muted">
              {legs.some((l) => !l.skipped) ? "This payment's split has run." : "Nothing to move: it all stays in your dollars."}{" "}
              <Link href="/activity" className="underline">
                See Activity
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import type { AssetWithQuote } from "@/lib/assets/quotes";
import type { Asset } from "@/lib/assets/registry";
import type { FairPrice } from "@/lib/fairprice/service";
import { getJson } from "@/lib/getJson";
import { pollWhileVisible } from "@/lib/poll";
import { amountProblem, builtSolCost, estimateSolCost, percentOf, sellRawForUsd, solProblem, toRaw, type SolCost } from "@/lib/trade/amounts";
import { DEFAULT_SLIPPAGE_BPS, LAMPORTS, ORDER_MAX_AGE_MS, QUOTE_REFRESH_MS, SAFE_SOL_LAMPORTS, USDC_DECIMALS, type SlippageBps } from "@/lib/trade/config";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";
import { isUserRejection, type TradeErrorKind } from "@/lib/trade/errors";
import { priceVsMarket, type TradeQuote, type TradeSide } from "@/lib/trade/quote";
import type { TradeResult } from "@/lib/trade/service";
import { useSession } from "@/components/auth/session";

export interface WalletBalances {
  balances: Record<string, number>;
  raw: Record<string, string>;
  accounts: string[];
  solLamports: number;
}

export type Stage = "edit" | "building" | "confirm" | "signing" | "sending" | "done";

const DEBOUNCE_MS = 400;

/**
 * Buy or sell one asset for USDC through Jupiter. Shared by the mobile /buy and /sell screens and the desktop panels.
 * Nothing is built, signed or sent without a tap: polling quotes carry no wallet; the review tap builds the order
 * for the wallet; only the confirm tap signs and sends it.
 */
export function useTrade(asset: Asset, side: TradeSide, address: string | null, readOnly: boolean) {
  const session = useSession();
  const buy = side === "buy";
  const [amount, setAmount] = useState("5"); // dollars, when buying
  const [percent, setPercentState] = useState(100); // of the holding, when selling; small holdings can only be sold whole
  const [sellUsd, setSellUsdState] = useState<string | null>(null); // a typed dollar amount to sell; null: the % chip is used
  const setPercent = (p: number) => {
    setSellUsdState(null);
    setPercentState(p);
  };
  const setSellUsd = (v: string) => setSellUsdState(v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"));
  const [slippageBps, setSlippageBps] = useState<SlippageBps>(DEFAULT_SLIPPAGE_BPS);

  // Wallet: on load, on focus, and after every trade.
  const [wallet, setWallet] = useState<(WalletBalances & { address: string }) | null>(null);
  const [walletVersion, setWalletVersion] = useState(0);
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    const refresh = async () => {
      const res = await getJson<WalletBalances>(`/api/wallet/${address}/balances`);
      if (!cancelled && res) setWallet({ ...res, address });
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, [address, walletVersion]);
  const w = wallet && wallet.address === address ? wallet : null;

  // CoinGecko prices (for naira, "available" in dollars and the comparison line) and the fair price reference.
  const [market, setMarket] = useState<AssetWithQuote | null>(null);
  const [ngnPerUsd, setNgnPerUsd] = useState<number | null>(null);
  const [fair, setFair] = useState<FairPrice | null>(null);
  useEffect(() => {
    let cancelled = false;
    const stop = pollWhileVisible(async () => {
      const res = await getJson<{ assets: AssetWithQuote[] }>("/api/assets");
      if (cancelled || !res) return;
      setMarket(res.assets.find((a) => a.id === asset.id) ?? null);
      const usdc = res.assets.find((a) => a.kind === "cash")?.quote;
      if (usdc?.priceUsd && usdc.priceNgn) setNgnPerUsd(usdc.priceNgn / usdc.priceUsd);
    }, 30_000);
    void getJson<FairPrice>(`/api/assets/${asset.id}/fairprice`).then((f) => !cancelled && setFair(f));
    return () => {
      cancelled = true;
      stop();
    };
  }, [asset.id]);
  const priceUsd = market?.quote.priceUsd ?? null;

  // What's being spent, in raw units, and its rough dollar value for the checks.
  const heldShares = w?.balances[asset.id] ?? 0;
  const heldRaw = BigInt(w?.raw[asset.id] ?? "0");
  const heldUsd = priceUsd === null ? null : heldShares * priceUsd;
  // A typed sell amount is converted at CoinGecko's price; the quote then shows the exact shares and dollars.
  const custom = !buy && sellUsd !== null;
  const typed = custom && w && heldUsd !== null ? sellRawForUsd(heldRaw, heldUsd, Number(sellUsd)) : null;
  const raw = buy ? toRaw(amount, USDC_DECIMALS) : custom ? (typed?.raw ?? null) : percentOf(heldRaw, percent);
  const estimateUsd = buy ? Number(amount) : custom ? (typed?.usd ?? NaN) : heldUsd === null ? NaN : heldUsd * (percent / 100);
  const availableUsd = !w ? null : buy ? (w.balances.usdc ?? 0) : heldUsd;
  const sellAll = !buy && (custom ? !!typed?.all : percent === 100);
  // Nothing typed, or nothing held to sell: a neutral state (disabled button), not an error to show in red.
  const empty = buy ? !(Number(amount) > 0) : (!!w && heldRaw === BigInt(0)) || (custom && !(Number(sellUsd) > 0));
  const problem = amountProblem(estimateUsd, availableUsd, sellAll);
  const rawKey = raw && raw > BigInt(0) ? raw.toString() : null;

  // Live quote: debounced on change, then every 10s while the screen is visible.
  const [quote, setQuote] = useState<{ key: string; quote: TradeQuote } | null>(null);
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "busy" | "failed">("idle");
  const quoteKey = rawKey && !amountProblem(estimateUsd, null, sellAll) ? `${asset.id}|${side}|${rawKey}|${slippageBps}` : null;
  useEffect(() => {
    if (!quoteKey) return;
    let cancelled = false;
    let stop = () => {};
    const [id, s, amt, slip] = quoteKey.split("|");
    const fetchQuote = async () => {
      setQuoteState("loading");
      const res = await fetch(`/api/trade/quote?asset=${id}&side=${s}&amount=${amt}&slippageBps=${slip}`).catch(() => null);
      if (cancelled) return;
      if (res?.ok) {
        setQuote({ key: quoteKey, quote: (await res.json()) as TradeQuote });
        setQuoteState("idle");
      } else setQuoteState(res?.status === 503 || res?.status === 429 ? "busy" : "failed");
    };
    const timer = setTimeout(() => (stop = pollWhileVisible(() => void fetchQuote(), QUOTE_REFRESH_MS)), DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stop();
    };
  }, [quoteKey]);
  const live = quote && quote.key === quoteKey ? quote.quote : null;

  // SOL: fee + one-time rent if the wallet lacks the token account it receives into.
  const receiveId = buy ? asset.id : "usdc";
  const needsAccount = !!w && !w.accounts.includes(receiveId);
  const rent = buy ? LAMPORTS.xstockAccountRent : LAMPORTS.splAccountRent;
  const costOf = useCallback(
    (q: TradeQuote | null): SolCost => {
      const est = estimateSolCost(needsAccount, rent);
      if (!q?.built) return est;
      return builtSolCost(q.built.cost, needsAccount, rent);
    },
    [needsAccount, rent]
  );
  // SOL is required unless a built order says gasless (none does with our fixed slippage, see SAFE_SOL_LAMPORTS).
  const solIssue = (q: TradeQuote | null) => (!w || q?.built?.gasless ? null : solProblem(costOf(q), w.solLamports, buy && needsAccount ? SAFE_SOL_LAMPORTS : 0));

  // The official verdict is the asset page's card (CoinGecko's price vs other issuers); "Buy anyway" follows it.
  const priceOff = fair?.result.status === "off";
  const [armed, setArmed] = useState<string | null>(null); // "Buy anyway" needs a second tap for this quote key

  // Review → confirm → sign → send.
  const [stage, setStage] = useState<Stage>("edit");
  const [order, setOrder] = useState<{ quote: TradeQuote; builtAt: number; refreshed: boolean } | null>(null);
  const [result, setResult] = useState<TradeResult | { status: "failed"; error: TradeErrorKind; signature: null } | null>(null);

  /** Failures also go to the server log: step, code and asset only (never the transaction). */
  const report = (step: "build" | "sign" | "execute", code: string) => {
    void fetch("/api/trade/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ step, code, asset: asset.id, side }),
      keepalive: true,
    }).catch(() => {});
  };

  const fail = (error: TradeErrorKind, step?: "build" | "sign" | "execute", code?: string) => {
    if (step) report(step, code ?? error);
    setResult({ status: "failed", error, signature: null });
    setStage("done");
  };

  const build = async (): Promise<TradeQuote | null> => {
    if (!address || !rawKey) return null;
    const res = await fetch(
      `/api/trade/quote?asset=${asset.id}&side=${side}&amount=${rawKey}&slippageBps=${slippageBps}&taker=${address}`
    ).catch(() => null);
    if (!res?.ok) {
      fail(res?.status === 503 || res?.status === 429 ? "busy" : "unknown", "build", `http_${res?.status ?? "network"}`);
      return null;
    }
    const q = (await res.json()) as TradeQuote;
    if (q.problem || !q.built) {
      fail(q.problem ?? "unknown", "build", q.problem ?? "not_built");
      return null;
    }
    return q;
  };

  /** The Buy / Sell tap: builds the order for this wallet and opens the confirm sheet. */
  const review = async () => {
    if (priceOff && armed !== quoteKey) {
      setArmed(quoteKey);
      return;
    }
    setStage("building");
    const q = await build();
    if (!q) return;
    setOrder({ quote: q, builtAt: Date.now(), refreshed: false });
    setStage("confirm");
  };

  /** The confirm tap: signs in the wallet, then Jupiter lands it. A stale order is rebuilt and shown again first. */
  const confirm = async () => {
    if (!order || readOnly) return;
    if (Date.now() - order.builtAt > ORDER_MAX_AGE_MS) {
      setStage("building");
      const q = await build();
      if (!q) return;
      setOrder({ quote: q, builtAt: Date.now(), refreshed: true });
      setStage("confirm");
      return; // the user sees the new numbers and taps again
    }
    setStage("signing");
    let signed: Uint8Array;
    try {
      signed = await session.signTransaction(fromBase64(order.quote.built!.transaction));
    } catch (err) {
      console.error("[trade] signing failed", err);
      const rejected = isUserRejection(err);
      return fail(rejected ? "rejected" : "unknown", "sign", rejected ? "rejected" : err instanceof Error ? err.name : typeof err);
    }
    setStage("sending");
    const res = await fetch("/api/trade/execute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ asset: asset.id, side, requestId: order.quote.requestId, signedTransaction: toBase64(signed) }),
    }).catch(() => null);
    if (!res?.ok) return fail(res?.status === 503 || res?.status === 429 ? "busy" : "unknown", "execute", `http_${res?.status ?? "network"}`);
    const result = (await res.json()) as TradeResult;
    if (result.status === "failed") report("execute", result.error);
    setResult(result);
    setStage("done");
    setWalletVersion((n) => n + 1);
  };

  const shown = order?.quote ?? live;

  const close = () => {
    // After a trade the old amount no longer fits the new balance: start again quietly.
    if (result?.status === "success") {
      if (buy) setAmount("");
      else setPercent(100); // also clears a typed amount
    }
    setStage("edit");
    setOrder(null);
    setResult(null);
  };

  return {
    amount,
    setAmount,
    percent,
    setPercent,
    sellUsd,
    setSellUsd,
    custom,
    sellAll,
    // Shares a sell would spend: the quote's when it's in, else in proportion to the holding.
    sellShares: buy || !Number.isFinite(estimateUsd) || !heldUsd ? null : sellAll ? heldShares : (heldShares * Math.min(estimateUsd, heldUsd)) / heldUsd,
    slippageBps,
    setSlippageBps,
    wallet: w,
    heldShares,
    priceUsd,
    ngnPerUsd,
    estimateUsd,
    availableUsd,
    problem: empty ? null : problem,
    empty,
    // While a built order is open (confirm sheet), the panel behind shows that frozen order, not the live quote.
    quote: shown,
    quoteState,
    solCost: costOf(shown),
    solProblem: solIssue(live),
    orderSolProblem: order ? solIssue(order.quote) : null,
    orderCost: order ? costOf(order.quote) : null,
    vsMarket: shown ? priceVsMarket(shown.pricePerShare, fair?.reference?.priceUsd) : null,
    priceOff,
    armed: priceOff && armed === quoteKey,
    stage,
    order,
    result,
    review,
    confirm,
    close,
  };
}

export type Trade = ReturnType<typeof useTrade>;

import { describe, expect, it } from "vitest";
import built from "./fixtures/jupiter-order-nvda-built.json";
import quoteOnly from "./fixtures/jupiter-order-nvda-quote.json";
import noFunds from "./fixtures/jupiter-order-insufficient-funds.json";
import aaplSell from "./fixtures/jupiter-order-aapl-sell.json";
import slippageTx from "./fixtures/tx-jupiter-slippage-failed.json";
import buyTx from "./fixtures/tx-nvda-buy.json";
import sellTx from "./fixtures/tx-nvda-sell.json";
import { findAsset, REGISTRY } from "@/lib/assets/registry";
import { parseSwap, type ChainTx } from "@/lib/solana/activity";
import { currentMultiplier } from "@/lib/solana/balances";
import {
  amountProblem,
  estimateSolCost,
  formatSol,
  fromRaw,
  networkFeeLamports,
  percentOf,
  sellRawForUsd,
  solProblem,
  toRaw,
} from "@/lib/trade/amounts";
import { DEFAULT_SLIPPAGE_BPS, LAMPORTS, SLIPPAGE_OPTIONS_BPS, USDC_MINT } from "@/lib/trade/config";
import { executeErrorKind, isUserRejection, orderErrorKind, TRADE_ERROR_COPY } from "@/lib/trade/errors";
import { impactTone, toTradeQuote, type JupiterOrder } from "@/lib/trade/quote";
import { checkTradeRequest, TradeInputError } from "@/lib/trade/service";

const NVDA = { decimals: 8, multiplier: 1.0028200945446666 }; // read from the mint's scaledUiAmountConfig on 3 Dec 2026
const AAPL = { decimals: 8, multiplier: 1.0038023030588032 };

describe("amounts", () => {
  it("converts dollars to raw USDC without float error", () => {
    expect(toRaw("0.29", 6)).toBe(BigInt(290000)); // Number("0.29") * 1e6 = 289999.99…
    expect(toRaw("12", 6)).toBe(BigInt(12000000));
    expect(toRaw(".5", 6)).toBe(BigInt(500000));
    expect(toRaw("1.2345678", 6)).toBe(BigInt(1234567)); // extra decimals cut
    for (const bad of ["", ".", "-1", "1e3", "1,5", "abc"]) expect(toRaw(bad, 6)).toBeNull();
  });

  it("applies the scaled UI multiplier and takes exact percentages of raw balances", () => {
    expect(fromRaw("681160", 8, NVDA.multiplier)).toBeCloseTo(0.0068308, 7);
    const raw = BigInt("81642227");
    expect(percentOf(raw, 100)).toBe(raw); // Sell all leaves nothing behind
    expect(percentOf(raw, 25)).toBe(BigInt(20410556)); // rounds down, never more than held
  });

  it("turns a typed sell amount into raw units, capped at the holding, selling all within 1%", () => {
    const raw = BigInt("81642227"); // worth $20.00 in this test
    expect(sellRawForUsd(raw, 20, 5)).toEqual({ raw: BigInt(20410556), usd: 5, all: false }); // a quarter, rounded down
    expect(sellRawForUsd(raw, 20, 19.79)).toMatchObject({ raw: BigInt(80784901), all: false }); // just outside 1%: partial, rounded down
    expect(sellRawForUsd(raw, 20, 19.8)).toEqual({ raw, usd: 20, all: true }); // within 1% under: sell all, no dust
    expect(sellRawForUsd(raw, 20, 20.2)).toEqual({ raw, usd: 20, all: true }); // within 1% over: sell all
    expect(sellRawForUsd(raw, 20, 25)).toEqual({ raw, usd: 25, all: false }); // too much: capped, usd kept for the error
    expect(amountProblem(25, 20)).toBe("You have $20.00 available.");
    expect(amountProblem(sellRawForUsd(raw, 20, 0.4).usd, 20)).toBe("The minimum is $0.50.");
    for (const bad of [0, NaN, -1]) expect(sellRawForUsd(raw, 20, bad).raw).toBe(BigInt(0));
    expect(sellRawForUsd(BigInt(0), 0, 5).raw).toBe(BigInt(0)); // nothing held
  });

  it("validates the amount in plain words, including the beta min and max", () => {
    expect(amountProblem(0, 10)).toBe("Enter an amount.");
    expect(amountProblem(NaN, 10)).toBe("Enter an amount.");
    expect(amountProblem(0.49, 10)).toBe("The minimum is $0.50.");
    expect(amountProblem(0.5, 10)).toBeNull();
    expect(amountProblem(500, 1000)).toBeNull();
    expect(amountProblem(500.01, 1000)).toBe("During the beta the most per trade is $500.00.");
    expect(amountProblem(12, 10.5)).toBe("You have $10.50 available.");
    expect(amountProblem(10.5, 10.5)).toBeNull();
    expect(amountProblem(12, null)).toBeNull(); // balance not loaded yet
  });

  it("lets Sell all go below the minimum, but not a partial sell", () => {
    expect(amountProblem(0.49, 0.49, true)).toBeNull(); // a $0.50 buy, after fees
    expect(amountProblem(0.25, 0.49, false)).toBe("The minimum is $0.50.");
    expect(amountProblem(0, 0, true)).toBe("Enter an amount.");
    expect(amountProblem(600, 600, true)).toBe("During the beta the most per trade is $500.00.");
  });
});

describe("SOL fee and rent estimate", () => {
  it("adds token account rent only when the wallet doesn't have the account", () => {
    const fresh = estimateSolCost(true);
    expect(fresh.rentLamports).toBe(1_559_560); // 179-byte Token-2022 account, measured on mainnet
    expect(estimateSolCost(false).rentLamports).toBe(0);
    expect(estimateSolCost(true, LAMPORTS.splAccountRent).rentLamports).toBe(1_488_440);
    expect(networkFeeLamports(fresh)).toBe(5_000 + 150_000 + 1_559_560);
  });

  it("requires the fee plus the wallet's rent-exempt reserve", () => {
    const cost = { signatureLamports: 5_000, priorityLamports: 127_785, rentLamports: 1_559_560 }; // a real built order + rent
    const needed = 5_000 + 127_785 + 1_559_560 + 650_240;
    expect(solProblem(cost, needed)).toBeNull();
    expect(solProblem(cost, needed - 1)).toBe(
      "You need a little SOL for network fees (about 0.0024 SOL). Add some on Add money."
    );
    expect(solProblem(cost, needed - 1, 10_000_000)).toContain("about 0.0100 SOL");
    expect(formatSol(2_342_585)).toBe("0.0024"); // rounded up, never too little
    expect(formatSol(1_000_000)).toBe("0.0010");
  });
});

describe("quote to display", () => {
  it("maps a real built buy order (Nvidia, $1)", () => {
    const q = toTradeQuote(built as JupiterOrder, "buy", NVDA, null);
    expect(q.usd).toBe(1);
    expect(q.shares).toBeCloseTo(0.00683081, 8);
    expect(q.pricePerShare).toBeCloseTo(146.4, 1);
    expect(q.minReceived).toBeCloseTo(0.0067967, 7); // otherAmountThreshold after 0.5% slippage
    expect(q.impactPct).toBe(0); // Jupiter's +0.12 means the output is worth more: no cost
    expect(q.slippageBps).toBe(50);
    expect(q.feeBps).toBe(10);
    expect(q.built?.cost).toEqual({ signatureLamports: 5000, priorityLamports: 127785, rentLamports: 0 });
    expect(q.built?.gasless).toBe(false);
  });

  it("maps a real quote without a taker: nothing to sign", () => {
    const q = toTradeQuote(quoteOnly as JupiterOrder, "buy", NVDA, null);
    expect(q.built).toBeNull();
    expect(q.shares).toBeCloseTo(0.00683203, 8);
  });

  it("maps a real sell order (Apple) and turns a negative price impact into a cost", () => {
    const q = toTradeQuote(aaplSell as JupiterOrder, "sell", AAPL, null);
    expect(q.shares).toBeCloseTo(0.01003802, 8);
    expect(q.usd).toBe(3.489487);
    expect(q.minReceived).toBe(3.472039);
    expect(q.impactPct).toBeCloseTo(0.111, 3);
    expect(q.pricePerShare).toBeCloseTo(347.63, 2);
  });

  it("colours price impact green under 0.5%, amber to 1%, red above", () => {
    expect(impactTone(0)).toBe("good");
    expect(impactTone(0.49)).toBe("good");
    expect(impactTone(0.5)).toBe("warn");
    expect(impactTone(1)).toBe("warn");
    expect(impactTone(1.01)).toBe("bad");
  });

  it("reads the multiplier that applies now", () => {
    const info = {
      decimals: 8,
      extensions: [
        {
          extension: "scaledUiAmountConfig",
          state: { multiplier: "1.001701196801074", newMultiplier: "1.0028200945446666", newMultiplierEffectiveTimestamp: 1796175000 },
        },
      ],
    };
    expect(currentMultiplier(info, 1796174999)).toBe(1.001701196801074);
    expect(currentMultiplier(info, 1796175000)).toBe(1.0028200945446666);
    expect(currentMultiplier({ decimals: 6 }, 1)).toBe(1); // USDC: no extension
  });
});

describe("error mapping", () => {
  it("maps every failure case to its own message", () => {
    // A real failed Jupiter swap: program error 6001 (0x1771) is SlippageToleranceExceeded.
    const log = slippageTx.logMessages.at(-1)!;
    expect(executeErrorKind(-1000, log)).toBe("slippage");
    expect(executeErrorKind(undefined, JSON.stringify(slippageTx.err))).toBe("slippage");
    expect(executeErrorKind(-1, "Missing cached order")).toBe("expired");
    expect(executeErrorKind(-1005, "")).toBe("expired");
    expect(executeErrorKind(-2003, "")).toBe("expired");
    expect(executeErrorKind(-1000, "Failed to land")).toBe("congestion");
    expect(executeErrorKind(-1001, "Transfer: insufficient funds")).toBe("insufficient_funds");
    expect(executeErrorKind(-1001, "Attempt to debit an account but found no record of a prior credit. insufficient lamports")).toBe(
      "insufficient_sol"
    );
    expect(executeErrorKind(-1001, "something new")).toBe("unknown");
    expect(orderErrorKind((noFunds as JupiterOrder).errorCode)).toBe("insufficient_funds"); // real /order response
    expect(orderErrorKind(2)).toBe("insufficient_sol");
    expect(orderErrorKind(undefined)).toBeNull();
  });

  it("recognises wallet rejections from Privy and wallet-standard wallets", () => {
    expect(isUserRejection(new Error("The user rejected the request."))).toBe(true); // Privy
    expect(isUserRejection({ code: 4001, message: "x" })).toBe(true);
    expect(isUserRejection(new Error("User rejected the request."))).toBe(true); // Phantom
    expect(isUserRejection(new Error("Network error"))).toBe(false);
    expect(isUserRejection(null)).toBe(false);
  });

  it("never shows raw error text: every kind has fixed copy", () => {
    for (const copy of Object.values(TRADE_ERROR_COPY)) {
      expect(copy.title).toBeTruthy();
      expect(copy.body).not.toMatch(/0x|error code|undefined/i);
    }
  });
});

describe("slippage settings and request checks", () => {
  const apple = findAsset("apple");
  const ok = { asset: apple, side: "buy", amount: "1000000", slippageBps: DEFAULT_SLIPPAGE_BPS };

  it("offers 0.5% (default) and 1% only", () => {
    expect(SLIPPAGE_OPTIONS_BPS).toEqual([50, 100]);
    expect(DEFAULT_SLIPPAGE_BPS).toBe(50);
    expect(() => checkTradeRequest({ ...ok, slippageBps: 100 })).not.toThrow();
    expect(() => checkTradeRequest({ ...ok, slippageBps: 300 })).toThrow(TradeInputError);
  });

  it("enforces the limits on the server too", () => {
    expect(() => checkTradeRequest(ok)).not.toThrow();
    expect(() => checkTradeRequest({ ...ok, amount: "499999" })).toThrow(TradeInputError); // $0.499999
    expect(() => checkTradeRequest({ ...ok, amount: "500000001" })).toThrow(TradeInputError); // $500.000001
    expect(() => checkTradeRequest({ ...ok, amount: "1.5" })).toThrow(TradeInputError);
    expect(() => checkTradeRequest({ ...ok, side: "short" })).toThrow(TradeInputError);
    expect(() => checkTradeRequest({ ...ok, asset: findAsset("usdc") })).toThrow(TradeInputError);
    expect(() => checkTradeRequest({ ...ok, asset: undefined })).toThrow(TradeInputError);
  });
});

describe("activity parsing (real mainnet swaps)", () => {
  const idByMint = new Map(REGISTRY.map((a) => [a.solanaMint, a.id]));
  const OWNER = "Hasda78TSaT9bjiPxDBvP4GpohFpP3TDTaJEcCYK5kyN";

  it("reads a buy: amounts match the pool's trade record on CoinGecko", () => {
    expect(parseSwap(buyTx as ChainTx, OWNER, USDC_MINT, idByMint)).toEqual({
      signature: buyTx.transaction.signatures[0],
      time: buyTx.blockTime * 1000,
      side: "buy",
      assetId: "nvidia",
      shares: 0.81642227,
      usd: 119.491514,
    });
  });

  it("reads a sell", () => {
    const item = parseSwap(sellTx as ChainTx, OWNER, USDC_MINT, idByMint);
    expect(item).toMatchObject({ side: "sell", assetId: "nvidia", shares: 0.81914673, usd: 120.113168 });
  });

  it("ignores other wallets, failed transactions and swaps outside the registry", () => {
    expect(parseSwap(buyTx as ChainTx, "11111111111111111111111111111111", USDC_MINT, idByMint)).toBeNull();
    expect(parseSwap({ ...(buyTx as ChainTx), meta: { ...buyTx.meta, err: { InstructionError: [4, { Custom: 6001 }] } } }, OWNER, USDC_MINT, idByMint)).toBeNull();
    expect(parseSwap(buyTx as ChainTx, OWNER, USDC_MINT, new Map([[USDC_MINT, "usdc"]]))).toBeNull();
  });
});

describe("price vs market line", () => {
  it("is neutral under 1%, amber to 2%, red above, and says above or below", async () => {
    const { priceVsMarket } = await import("@/lib/trade/quote");
    expect(priceVsMarket(100.3, 100)).toEqual({ text: "Your price: 0.3% above market", tone: "muted" });
    expect(priceVsMarket(98.5, 100)).toEqual({ text: "Your price: 1.5% below market", tone: "warn" });
    expect(priceVsMarket(102, 100)?.tone).toBe("warn");
    expect(priceVsMarket(102.1, 100)?.tone).toBe("bad");
    expect(priceVsMarket(100.01, 100)?.text).toBe("Your price: same as market");
    expect(priceVsMarket(100, null)).toBeNull();
  });

  it("treats 'below the gasless minimum' as needing SOL", () => {
    expect(orderErrorKind(3)).toBe("insufficient_sol");
  });
});

describe("a wallet too low on SOL for Jupiter to build the order", () => {
  it("says so (with the quote) under 0.01 SOL, and stays a plain failure above it", async () => {
    const { vi } = await import("vitest");
    const { quoteTrade } = await import("@/lib/trade/service");
    vi.stubEnv("SOLANA_RPC_URL", "https://rpc.example");
    vi.spyOn(console, "error").mockImplementation(() => {});
    let lamports = 4_183_309; // the real case, 8 Dec 2026: first S&P 500 buy
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/order?")) return String(url).includes("taker=") ? Response.json({ error: "Failed to get quotes" }, { status: 400 }) : Response.json(quoteOnly);
      const { method } = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
      if (method === "getBalance") return Response.json({ result: { value: lamports } });
      if (method === "getAccountInfo") return Response.json({ result: { value: { data: { parsed: { info: { decimals: 8, extensions: [] } } } } } });
      return Response.json({}, { status: 500 });
    });
    const buy = { asset: findAsset("nvidia")!, side: "buy" as const, amount: "1000000", slippageBps: 50, taker: "wallet" };
    expect(await quoteTrade(buy)).toMatchObject({ problem: "insufficient_sol", built: null });
    expect(TRADE_ERROR_COPY.insufficient_sol.body).toContain("at least 0.01 SOL");
    lamports = 10_000_000;
    await expect(quoteTrade(buy)).rejects.toThrow("Failed to get quotes");
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });
});

describe("POST /api/trade/report", () => {
  it("logs step, code, asset and side only, and refuses anything else", async () => {
    const { vi } = await import("vitest");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await import("@/app/api/trade/report/route");
    const post = (body: unknown) => POST(new Request("http://localhost/api/trade/report", { method: "POST", body: JSON.stringify(body) }));
    expect((await post({ step: "sign", code: "rejected", asset: "nvidia", side: "buy" })).status).toBe(204);
    expect(String(log.mock.calls.at(-1)?.[0])).toBe("[trade] client reported failure: step=sign code=rejected asset=nvidia side=buy");
    expect((await post({ step: "sign", code: "AQAAAAAAAAAA+/==", asset: "nvidia", side: "buy" })).status).toBe(400); // not a code
    expect((await post({ step: "steal", code: "x", asset: "nvidia", side: "buy" })).status).toBe(400);
    log.mockRestore();
  });
});

describe("built order SOL cost (checked against real 5N97… trades, 3 Dec 2026)", () => {
  // Jupiter's order for a $0.50 Nvidia buy into a wallet that already holds the Nvidia account.
  const jupiter = { signatureLamports: 5_000, priorityLamports: 3_551, rentLamports: 1_488_440 };

  it("shows only the fee when the wallet already has the account (on chain the buy cost 5,452 lamports, no rent)", async () => {
    const { builtSolCost, networkFeeLamports, solProblem } = await import("@/lib/trade/amounts");
    const cost = builtSolCost(jupiter, false, 1_559_560);
    expect(networkFeeLamports(cost)).toBe(8_551); // ≈ 0.0001 SOL, not 0.0015
    expect(cost.transientLamports).toBe(1_488_440);
    // The wallet still needs that rent for the moment a temporary account exists: the balance check keeps it.
    expect(solProblem(cost, 650_240 + 8_551 + 1_488_440)).toBeNull();
    expect(solProblem(cost, 650_240 + 8_551)).not.toBeNull();
  });

  it("keeps the rent of a new 179-byte xStock account (first buy: +1,559,560 lamports kept)", async () => {
    const { builtSolCost, networkFeeLamports } = await import("@/lib/trade/amounts");
    const cost = builtSolCost(jupiter, true, 1_559_560);
    expect(cost.rentLamports).toBe(1_559_560);
    expect(networkFeeLamports(cost)).toBe(5_000 + 3_551 + 1_559_560);
  });
});

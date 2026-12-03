import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import spl from "./fixtures/rpc-token-accounts-spl.json";
import token2022 from "./fixtures/rpc-token-accounts-token2022.json";
import { REGISTRY } from "@/lib/assets/registry";
import type { AssetWithQuote, Quote } from "@/lib/assets/quotes";
import { sumByMint, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID, type TokenAccountsResponse } from "@/lib/solana/balances";
import { holdingsHistory, portfolioTotals, valueHoldings } from "@/lib/portfolio/value";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";

const { GET } = await import("@/app/api/wallet/[address]/balances/route");
// A real mainnet wallet's accounts (trimmed): USDC + one other token on SPL; Apple, Nvidia + one other on Token-2022.
const OWNER = "GQEwLMrpyr9x99CnHFAnQhHrwm7a36Qc1FYEw9Cdp6kG";
const RPC_URL = "https://rpc.example.com/?api-key=secret-key";

const call = async (address: string) => {
  const res = await GET(new Request(`http://localhost/api/wallet/${address}/balances`), {
    params: Promise.resolve({ address }),
  });
  return { status: res.status, body: await res.json() };
};

function mockRpc(byProgram: Record<string, unknown>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const { method, params } = JSON.parse(String(init?.body));
    if (method === "getBalance") return Response.json({ jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: 12_345_678 } });
    return Response.json({ jsonrpc: "2.0", id: 1, ...(byProgram[params[1].programId] as object) });
  });
}

describe("GET /api/wallet/[address]/balances", () => {
  beforeEach(() => vi.stubEnv("SOLANA_RPC_URL", RPC_URL));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("reads both token programs and keeps only registry mints", async () => {
    const fetch = mockRpc({ [TOKEN_PROGRAM_ID]: { result: spl }, [TOKEN_2022_PROGRAM_ID]: { result: token2022 } });
    const { status, body } = await call(OWNER);
    expect(status).toBe(200);
    expect(body.balances).toEqual({ usdc: 745120.004179, apple: 274.56330337, nvidia: 1081.78103211 });
    expect(body.solLamports).toBe(12_345_678);
    expect(body.accounts.sort()).toEqual(["apple", "nvidia", "usdc"]);
    expect(Object.keys(body.raw).sort()).toEqual(["apple", "nvidia", "usdc"]);
    expect(body.raw.usdc).toBe("745120004179");
    const programs = fetch.mock.calls
      .map(([, init]) => JSON.parse(String(init?.body)))
      .filter((b) => b.method === "getTokenAccountsByOwner")
      .map((b) => b.params[1].programId);
    expect(programs.sort()).toEqual([TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].sort());
  });

  it("rejects bad addresses before calling the RPC", async () => {
    const fetch = mockRpc({});
    expect((await call("not-an-address")).status).toBe(400);
    expect((await call("0OIl" + "1".repeat(40))).status).toBe(400); // 0, O, I, l aren't base58
    expect(fetch).not.toHaveBeenCalled();
  });

  it("maps RPC errors and missing config to generic errors without leaking the RPC URL", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockRpc({ [TOKEN_PROGRAM_ID]: { error: { code: -32602, message: "bad" } }, [TOKEN_2022_PROGRAM_ID]: { result: token2022 } });
    const failed = await call(OWNER);
    expect(failed.status).toBe(502);
    expect(JSON.stringify(failed.body)).not.toContain("secret-key");
    vi.stubEnv("SOLANA_RPC_URL", "");
    expect((await call(OWNER)).status).toBe(503);
  });
});

describe("sumByMint", () => {
  it("adds several accounts of one mint and drops empty ones", () => {
    const apple = token2022.value.find((a) => a.account.data.parsed.info.mint.startsWith("XsbEh"))!;
    const empty = structuredClone(apple);
    empty.account.data.parsed.info.mint = "So11111111111111111111111111111111111111112";
    empty.account.data.parsed.info.tokenAmount.uiAmountString = "0";
    const totals = sumByMint([{ value: [apple, apple, empty] }] as TokenAccountsResponse[]);
    expect(totals.get(apple.account.data.parsed.info.mint)).toBeCloseTo(549.12660674, 8);
    expect(totals.has("So11111111111111111111111111111111111111112")).toBe(false);
  });
});

const quote = (priceUsd: number | null, change24hPct: number | null, ngnPerUsd = 1500): Quote => ({
  priceUsd,
  priceNgn: priceUsd === null ? null : priceUsd * ngnPerUsd,
  change24hPct,
  lastUpdatedAt: null,
});
const withQuote = (id: string, q: Quote): AssetWithQuote => ({ ...REGISTRY.find((a) => a.id === id)!, quote: q });

describe("valueHoldings and portfolioTotals", () => {
  const assets = [
    withQuote("apple", quote(200, 10)), // worth 400 now, 363.64 a day ago
    withQuote("usdc", quote(1, 0)),
    withQuote("tesla", quote(100, -20)), // worth 100 now, 125 a day ago
    withQuote("nvidia", quote(null, null)),
  ];

  it("values only held assets, largest first", () => {
    const h = valueHoldings({ apple: 2, usdc: 50, tesla: 1, meta: 0 }, assets);
    expect(h.map((x) => x.asset.id)).toEqual(["apple", "tesla", "usdc"]);
    expect(h[0]).toMatchObject({ amount: 2, valueUsd: 400, valueNgn: 600_000 });
    expect(h[0].change24hUsd).toBeCloseTo(400 - 400 / 1.1, 9);
  });

  it("works out the 24h change from each holding's own change", () => {
    const t = portfolioTotals(valueHoldings({ apple: 2, usdc: 50, tesla: 1 }, assets));
    const previous = 400 / 1.1 + 50 + 125;
    expect(t.valueUsd).toBe(550);
    expect(t.valueNgn).toBe(825_000);
    expect(t.change24hUsd).toBeCloseTo(550 - previous, 9);
    expect(t.change24hPct).toBeCloseTo(((550 - previous) / previous) * 100, 9);
    expect(t.unpriced).toBe(0);
  });

  it("leaves unpriced holdings out of the totals and counts them", () => {
    const t = portfolioTotals(valueHoldings({ nvidia: 3, usdc: 10 }, assets));
    expect(t).toMatchObject({ valueUsd: 10, change24hUsd: 0, change24hPct: 0, unpriced: 1 });
  });

  it("treats a holding with no 24h change as unchanged", () => {
    const t = portfolioTotals(valueHoldings({ usdc: 100 }, [withQuote("usdc", quote(1, null))]));
    expect(t).toMatchObject({ valueUsd: 100, change24hUsd: 0, change24hPct: 0 });
  });

  it("is empty for a new wallet", () => {
    const h = valueHoldings({}, assets);
    expect(h).toEqual([]);
    expect(portfolioTotals(h)).toEqual({ valueUsd: 0, valueNgn: 0, change24hUsd: 0, change24hPct: null, unpriced: 0 });
  });
});

describe("holdingsHistory", () => {
  it("puts series with different timestamps on one grid, carrying prices forward", () => {
    const history = holdingsHistory(
      [
        { amount: 2, prices: [[0, 10], [100, 20]] },
        { amount: 1, prices: [[50, 5], [80, 7]] },
      ],
      3
    );
    // Window starts where every series has data (t=50). t=50: 2×10 + 1×5 · t=75: 2×10 + 1×5 · t=100: 2×20 + 1×7
    expect(history).toEqual([[50, 25], [75, 25], [100, 47]]);
  });

  it("handles no data and a single point", () => {
    expect(holdingsHistory([])).toEqual([]);
    expect(holdingsHistory([{ amount: 3, prices: [[5, 2]] }])).toEqual([[5, 6]]);
  });
});

describe("createRateLimiter", () => {
  it("allows the limit per window, then blocks with a retry time, per key", () => {
    const check = createRateLimiter(2, 60_000);
    expect(check("a", 0).ok).toBe(true);
    expect(check("a", 1).ok).toBe(true);
    expect(check("a", 10_000)).toEqual({ ok: false, retryAfterSeconds: 50 });
    expect(check("b", 10_000).ok).toBe(true); // other IPs unaffected
    expect(check("a", 60_000).ok).toBe(true); // new window
  });

  it("reads the first forwarded IP", () => {
    const req = new Request("http://x", { headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } });
    expect(clientIp(req)).toBe("203.0.113.5");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});

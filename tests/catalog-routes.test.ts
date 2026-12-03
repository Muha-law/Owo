import { afterEach, describe, expect, it, vi } from "vitest";
import { findAsset, type Asset } from "@/lib/assets/registry";
import simplePrice from "./fixtures/simple-price.json";

// A discovered (non-curated) asset that only xStocks tokenizes, and one held but under the liquidity floor.
const CIRCLE: Asset = {
  id: "circle", name: "Circle", ticker: "CRCLx", kind: "stock", coingeckoId: "circle-xstock",
  solanaMint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", rwaId: "circle-internet-group", issuerId: "xstocks-ecosystem",
  about: "Tracks the price of Circle Internet Group (CRCL) stock. Tokenized by xStocks on Solana.",
  tile: { bg: "#101814", fg: "#FFFFFF", mark: "CRC" },
};
const THIN: Asset = { ...CIRCLE, id: "walmart", ticker: "WMTx", coingeckoId: "walmart-xstock", solanaMint: "Xs151QeqTCiuKtinzfRATnUESM2xTU6V9Wy8Vy538ci" };

const prices = vi.hoisted(() => ({ getSimplePrices: vi.fn() }));
const rwa = vi.hoisted(() => ({ getRwaMarkets: vi.fn(), getRwaTickers: vi.fn(), getRwaIssuer: vi.fn() }));
vi.mock("@/lib/coingecko/prices", () => prices);
vi.mock("@/lib/coingecko/rwa", () => rwa);
vi.mock("@/lib/assets/catalog", () => ({
  findKnownAsset: async (id: string) => findAsset(id) ?? [CIRCLE, THIN].find((a) => a.id === id),
  isListed: async (id: string) => id !== "walmart",
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("discovered assets", () => {
  it("with no other issuer, the fair price is 'no reference', never 'passed', and the all-issuer average isn't used", async () => {
    vi.stubEnv("COINGECKO_API_KEY", "test-key");
    vi.stubEnv("COINGECKO_PLAN", "pro");
    prices.getSimplePrices.mockResolvedValue({ ...simplePrice, "circle-xstock": { usd: 120, last_updated_at: 1764720000 } });
    rwa.getRwaTickers.mockResolvedValue({ tickers: [] }); // only xStocks' own markets, which are excluded
    rwa.getRwaIssuer.mockResolvedValue({ id: "xstocks-ecosystem", name: "xStocks", tokens: [{ id: "circle-xstock" }] });
    rwa.getRwaMarkets.mockResolvedValue([{ id: "circle-internet-group", tokenized_market_data: { current_price: 120 } }]);
    const { GET } = await import("@/app/api/assets/[id]/fairprice/route");
    const res = await GET(new Request("http://localhost/api/assets/circle/fairprice"), { params: Promise.resolve({ id: "circle" }) });
    const body = await res.json();
    expect(body).toMatchObject({ noReference: true, reference: null, result: { status: "unverified" } });
    expect(rwa.getRwaMarkets).not.toHaveBeenCalled();
  });

  it("when the reference call fails, it's 'can't verify right now', not 'no reference'", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("COINGECKO_API_KEY", "test-key");
    vi.stubEnv("COINGECKO_PLAN", "pro");
    prices.getSimplePrices.mockResolvedValue({ ...simplePrice, "circle-xstock": { usd: 120, last_updated_at: 1764720000 } });
    rwa.getRwaTickers.mockRejectedValue(new Error("CoinGecko 503"));
    rwa.getRwaIssuer.mockResolvedValue({ id: "xstocks-ecosystem", name: "xStocks", tokens: [] });
    const { GET } = await import("@/app/api/assets/[id]/fairprice/route");
    const body = await (await GET(new Request("http://localhost/api/assets/circle/fairprice"), { params: Promise.resolve({ id: "circle" }) })).json();
    expect(body).toMatchObject({ noReference: false, reference: null, result: { status: "unverified" } });
    expect(rwa.getRwaMarkets).not.toHaveBeenCalled();
  });

  it("refuses a buy of an asset under the liquidity floor, but quotes a sell of it", async () => {
    const { GET } = await import("@/app/api/trade/quote/route");
    const quote = (side: string) => GET(new Request(`http://localhost/api/trade/quote?asset=walmart&side=${side}&amount=1000000&slippageBps=50`));
    const buy = await quote("buy");
    expect(buy.status).toBe(400);
    expect((await buy.json()).error.message).toMatch(/not available to buy/);
    const { parseExecuteRequest } = await import("@/lib/trade/executeRequest");
    const parsed = await parseExecuteRequest({ asset: "walmart", side: "buy", requestId: "01a23bea-285c-7310", signedTransaction: "A".repeat(200) });
    expect(parsed.ok).toBe(false);
    expect((await parseExecuteRequest({ asset: "walmart", side: "sell", requestId: "01a23bea-285c-7310", signedTransaction: "A".repeat(200) })).ok).toBe(true);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import simplePrice from "./fixtures/simple-price.json";
import rwas from "./fixtures/rwas-markets-registry.json";
import appleTickers from "./fixtures/rwas-apple-tickers.json";

const prices = vi.hoisted(() => ({ getSimplePrices: vi.fn() }));
const rwa = vi.hoisted(() => ({ getRwaMarkets: vi.fn(), getRwaTickers: vi.fn(), getRwaIssuer: vi.fn() }));
vi.mock("@/lib/coingecko/prices", () => prices);
vi.mock("@/lib/coingecko/rwa", () => rwa);

const { GET } = await import("@/app/api/assets/[id]/fairprice/route");
const call = async (id: string) => {
  const res = await GET(new Request(`http://localhost/api/assets/${id}/fairprice`), { params: Promise.resolve({ id }) });
  return { status: res.status, body: await res.json() };
};

beforeEach(() => {
  vi.stubEnv("COINGECKO_API_KEY", "test-key");
  vi.stubEnv("COINGECKO_PLAN", "demo"); // Demo: per-issuer tickers aren't available, so the aggregate is used
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/assets/[id]/fairprice", () => {
  it("returns inputs and result from the xStock price and the RWA price", async () => {
    prices.getSimplePrices.mockResolvedValue(simplePrice); // apple-xstock usd 351.83
    rwa.getRwaMarkets.mockResolvedValue(rwas); // apple 350.95
    const { status, body } = await call("apple");
    expect(status).toBe(200);
    expect(body.xstock).toMatchObject({ coingeckoId: "apple-xstock", priceUsd: 351.83 });
    expect(body.reference).toMatchObject({ rwaId: "apple", method: "all_issuers", priceUsd: 350.95 });
    expect(body.result).toEqual({ status: "passed", diffPct: 0.2507, direction: "above" });
    expect(rwa.getRwaTickers).not.toHaveBeenCalled();
  });

  it("on a paid plan compares against other issuers only, leaving out every xStocks token", async () => {
    vi.stubEnv("COINGECKO_PLAN", "pro");
    prices.getSimplePrices.mockResolvedValue(simplePrice);
    rwa.getRwaTickers.mockResolvedValue(appleTickers); // 4 apple-xstock tickers, 6 other issuers, 1 stale, 1 anomaly
    rwa.getRwaIssuer.mockResolvedValue({ id: "xstocks-ecosystem", name: "xStocks", tokens: [{ id: "apple-xstock" }] });
    const { body } = await call("apple");
    expect(rwa.getRwaIssuer).toHaveBeenCalledWith("xstocks-ecosystem");
    expect(rwa.getRwaMarkets).not.toHaveBeenCalled();
    expect(body.reference).toMatchObject({ rwaId: "apple", method: "other_issuers", priceUsd: 350.692505 });
    expect(body.result).toEqual({ status: "passed", diffPct: 0.3244, direction: "above" });
  });

  it("falls back to the all-issuer average when the tickers call fails on a paid plan", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("COINGECKO_PLAN", "pro");
    prices.getSimplePrices.mockResolvedValue(simplePrice);
    rwa.getRwaTickers.mockRejectedValue(new Error("403"));
    rwa.getRwaIssuer.mockResolvedValue({ id: "xstocks-ecosystem", name: "xStocks", tokens: [] });
    rwa.getRwaMarkets.mockResolvedValue(rwas);
    const { body } = await call("apple");
    expect(body.reference).toMatchObject({ method: "all_issuers", priceUsd: 350.95 });
  });

  it("says unverified (not passed) when the RWA call fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    prices.getSimplePrices.mockResolvedValue(simplePrice);
    rwa.getRwaMarkets.mockRejectedValue(new Error("boom"));
    const { status, body } = await call("apple");
    expect(status).toBe(200);
    expect(body.reference.priceUsd).toBeNull();
    expect(body.result.status).toBe("unverified");
  });

  it("has no reference for USDC and does not call the RWA endpoint", async () => {
    prices.getSimplePrices.mockResolvedValue(simplePrice);
    const { body } = await call("usdc");
    expect(body.reference).toBeNull();
    expect(body.result.status).toBe("unverified");
    expect(rwa.getRwaMarkets).not.toHaveBeenCalled();
  });

  it("returns 404 for unknown ids and a generic 503 when prices fail", async () => {
    expect((await call("dogecoin")).status).toBe(404);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ConfigError } = await import("@/lib/config/env");
    prices.getSimplePrices.mockRejectedValue(new ConfigError("COINGECKO_API_KEY is not set"));
    const { status, body } = await call("apple");
    expect(status).toBe(503);
    expect(JSON.stringify(body)).not.toContain("COINGECKO");
  });
});

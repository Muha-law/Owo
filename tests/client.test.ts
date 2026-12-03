import { beforeEach, describe, expect, it, vi } from "vitest";
import { TTL, TtlCache } from "@/lib/coingecko/cache";
import { CoinGeckoError, cgGet, parseRetryAfter, type RequestOptions } from "@/lib/coingecko/client";
import { daysForRange } from "@/lib/coingecko/charts";
import { coinGeckoConfig } from "@/lib/config/env";
import simplePrice from "./fixtures/simple-price.json";
import timeRange401 from "./fixtures/error-401-time-range.json";

const KEY = "test-key-123";
const pro = coinGeckoConfig({ COINGECKO_API_KEY: KEY });
const demo = coinGeckoConfig({ COINGECKO_API_KEY: KEY, COINGECKO_PLAN: "demo" });

const respond = (body: unknown, init: ResponseInit = {}) =>
  vi.fn<typeof fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), init));

let cache: TtlCache;
beforeEach(() => {
  cache = new TtlCache();
});

const opts = (fetchImpl: typeof fetch, extra: Partial<RequestOptions> = {}): RequestOptions => ({
  ttlMs: TTL.price,
  config: pro,
  cache,
  fetchImpl,
  ...extra,
});

async function failure(promise: Promise<unknown>): Promise<CoinGeckoError> {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(CoinGeckoError);
  return err as CoinGeckoError;
}

describe("cgGet", () => {
  it("sends the pro key header to the pro base url", async () => {
    const fetchImpl = respond(simplePrice);
    await cgGet("/simple/price", { ids: "usd-coin" }, opts(fetchImpl));
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe("https://pro-api.coingecko.com/api/v3/simple/price?ids=usd-coin");
    expect(new Headers(init?.headers).get("x-cg-pro-api-key")).toBe(KEY);
    expect(String(url)).not.toContain(KEY);
  });

  it("sends the demo key header to the public base url", async () => {
    const fetchImpl = respond(simplePrice);
    await cgGet("/ping", {}, opts(fetchImpl, { config: demo }));
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe("https://api.coingecko.com/api/v3/ping");
    const headers = new Headers(init?.headers);
    expect(headers.get("x-cg-demo-api-key")).toBe(KEY);
    expect(headers.has("x-cg-pro-api-key")).toBe(false);
  });

  it("returns parsed JSON", async () => {
    const data = await cgGet("/simple/price", {}, opts(respond(simplePrice)));
    expect(data).toEqual(simplePrice);
  });

  it("maps 429 to rate_limit and reads retry-after", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond("", { status: 429, headers: { "retry-after": "39" } }))));
    expect(err.kind).toBe("rate_limit");
    expect(err.retryAfterSeconds).toBe(39);
  });

  it("maps 429 without retry-after", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond("", { status: 429 }))));
    expect(err.kind).toBe("rate_limit");
    expect(err.retryAfterSeconds).toBeUndefined();
  });

  it("maps 401 to auth and keeps CoinGecko's message (real time-range error)", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond(timeRange401, { status: 401 }))));
    expect(err.kind).toBe("auth");
    expect(err.message).toMatch(/past 365 days/);
  });

  it("maps 403 to auth", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond("forbidden", { status: 403 }))));
    expect(err.kind).toBe("auth");
  });

  it("redacts the key if CoinGecko echoes it", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond({ error: `bad key ${KEY}` }, { status: 401 }))));
    expect(err.message).not.toContain(KEY);
  });

  it("maps 5xx to upstream", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond("<html>oops</html>", { status: 503 }))));
    expect(err.kind).toBe("upstream");
    expect(err.status).toBe(503);
  });

  it("maps a non-JSON 200 to invalid_json", async () => {
    const err = await failure(cgGet("/x", {}, opts(respond("<html>not json</html>", { status: 200 }))));
    expect(err.kind).toBe("invalid_json");
  });

  it("times out", async () => {
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const err = await failure(cgGet("/x", {}, opts(hang, { timeoutMs: 20 })));
    expect(err.kind).toBe("timeout");
  });

  it("maps network failure to upstream", async () => {
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    const err = await failure(cgGet("/x", {}, opts(down)));
    expect(err.kind).toBe("upstream");
  });

  it("does not cache errors", async () => {
    const fetchImpl = respond("", { status: 500 });
    await failure(cgGet("/x", {}, opts(fetchImpl)));
    await failure(cgGet("/x", {}, opts(fetchImpl)));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("cache", () => {
  it("serves from cache within the TTL and refetches after it", async () => {
    let now = 1_000;
    cache = new TtlCache(() => now);
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(simplePrice)));
    await cgGet("/simple/price", { ids: "a" }, opts(fetchImpl));
    now += TTL.price - 1;
    await cgGet("/simple/price", { ids: "a" }, opts(fetchImpl));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now += 1;
    await cgGet("/simple/price", { ids: "a" }, opts(fetchImpl));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keys by params", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}"));
    await cgGet("/p", { ids: "a" }, opts(fetchImpl));
    await cgGet("/p", { ids: "b" }, opts(fetchImpl));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("has the agreed TTLs", () => {
    expect(TTL).toEqual({ price: 30_000, chart: 300_000, metadata: 3_600_000 });
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("60")).toBe(60);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("Wed, 02 Dec 2026 23:08:00 GMT", Date.parse("2026-12-02T23:07:30Z"))).toBe(30);
    expect(parseRetryAfter("soon")).toBeUndefined();
  });
});

describe("daysForRange", () => {
  it("maps ranges to days and caps All at 365 on demo", () => {
    expect(daysForRange("1D", "pro")).toBe("1");
    expect(daysForRange("1W", "pro")).toBe("7");
    expect(daysForRange("1M", "pro")).toBe("30");
    expect(daysForRange("3M", "pro")).toBe("90");
    expect(daysForRange("1Y", "pro")).toBe("365");
    expect(daysForRange("All", "pro")).toBe("max");
    expect(daysForRange("All", "demo")).toBe("365");
  });
});

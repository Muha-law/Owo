import { afterEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ cgGet: vi.fn() }));
vi.mock("@/lib/coingecko/client", () => client);

afterEach(() => vi.restoreAllMocks());

describe("getCoinImages", () => {
  const ids = Array.from({ length: 105 }, (_, i) => `coin-${i}`);
  const page = (q: { ids: string }) => q.ids.split(",").map((id) => ({ id, image: `https://img/${id}.png` }));

  it("asks in pages of 100 ids, so 105 ids are two requests", async () => {
    client.cgGet.mockImplementation(async (_path: string, q: { ids: string }) => page(q));
    const { getCoinImages } = await import("@/lib/coingecko/markets");
    const images = await getCoinImages(ids);
    expect(client.cgGet).toHaveBeenCalledTimes(2);
    expect(client.cgGet.mock.calls.map((c) => (c[1] as { ids: string }).ids.split(",").length)).toEqual([100, 5]);
    expect(Object.keys(images)).toHaveLength(105);
  });

  it("keeps the pages that worked and logs the failed one without the key; throws only when all fail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = Object.assign(new Error("CoinGecko rate limit reached"), { kind: "rate_limit", status: 429 });
    client.cgGet.mockImplementationOnce(async () => Promise.reject(err)).mockImplementationOnce(async (_p: string, q: { ids: string }) => page(q));
    const { getCoinImages } = await import("@/lib/coingecko/markets");
    expect(Object.keys(await getCoinImages(ids))).toHaveLength(5);
    expect(log).toHaveBeenCalledWith("[logos] /coins/markets page failed:", "rate_limit", 429, "CoinGecko rate limit reached");
    client.cgGet.mockRejectedValue(err);
    await expect(getCoinImages(ids)).rejects.toBe(err);
  });
});

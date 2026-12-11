import { afterEach, describe, expect, it, vi } from "vitest";
import { findAsset, type Asset } from "@/lib/assets/registry";

const apple = findAsset("apple")!;
const nvidia = findAsset("nvidia")!;
const catalog = vi.hoisted(() => ({ getCatalog: vi.fn() }));
const markets = vi.hoisted(() => ({ getCoinImages: vi.fn() }));
vi.mock("@/lib/assets/catalog", () => catalog);
vi.mock("@/lib/coingecko/markets", () => markets);
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));

const entry = (asset: Asset, image: string | null) => ({ asset, listed: true, liquidityUsd: null, liquidityLabel: null, volume24hUsd: null, image });
const get = async () => {
  const { GET } = await import("@/app/api/assets/images/route");
  const res = await GET();
  return { images: (await res.json()).images, cache: res.headers.get("cache-control") };
};

afterEach(() => vi.clearAllMocks());

describe("/api/assets/images", () => {
  it("uses the catalog's logos and asks CoinGecko only for the missing ones (a cold server's snapshot has none)", async () => {
    catalog.getCatalog.mockResolvedValue({ entries: [entry(apple, "https://img/apple.png"), entry(nvidia, null)], filtered: [] });
    markets.getCoinImages.mockResolvedValue({ [nvidia.coingeckoId]: "https://img/nvidia.png" });
    const { images, cache } = await get();
    expect(markets.getCoinImages).toHaveBeenCalledWith([nvidia.coingeckoId]);
    expect(images).toEqual({ apple: "https://img/apple.png", nvidia: "https://img/nvidia.png" });
    expect(cache).toBe("public, max-age=3600");
  });

  it("caches a partial map for a minute only", async () => {
    catalog.getCatalog.mockResolvedValue({ entries: [entry(apple, "https://img/apple.png"), entry(nvidia, null)], filtered: [] });
    markets.getCoinImages.mockResolvedValue({});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { images, cache } = await get();
    expect(images).toEqual({ apple: "https://img/apple.png" });
    expect(cache).toBe("public, max-age=60");
  });

  it("never caches an empty answer, so letter tiles aren't pinned for an hour", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    catalog.getCatalog.mockResolvedValue({ entries: [entry(apple, null)], filtered: [] });
    markets.getCoinImages.mockRejectedValue(new Error("CoinGecko 429"));
    const { images, cache } = await get();
    expect(images).toEqual({});
    expect(cache).toBe("no-store");
  });
});

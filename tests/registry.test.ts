import { describe, expect, it } from "vitest";
import { REGISTRY, RegistrySchema, findAsset } from "@/lib/assets/registry";
import { toQuote } from "@/lib/assets/quotes";
import simplePrice from "./fixtures/simple-price.json";
import appleDetail from "./fixtures/coins-apple-xstock.json";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("registry", () => {
  it("parses and covers the launch list", () => {
    expect(REGISTRY.map((a) => a.id)).toEqual([
      "apple", "nvidia", "tesla", "microsoft", "alphabet", "amazon", "meta", "sp500", "nasdaq100", "gold", "usdc",
    ]);
  });

  it("matches the Solana mint in the saved /coins/{id} response", () => {
    expect(findAsset("apple")?.solanaMint).toBe(appleDetail.platforms.solana);
  });

  it("rejects a malformed mint", () => {
    const bad = [{ ...REGISTRY[0], solanaMint: "0x9d275685dc284c8eb1c79f6aba7a63dc75ec890a" }];
    expect(RegistrySchema.safeParse(bad).success).toBe(false);
  });

  it("rejects duplicate ids and mints", () => {
    expect(RegistrySchema.safeParse([REGISTRY[0], REGISTRY[0]]).success).toBe(false);
    expect(RegistrySchema.safeParse([REGISTRY[0], { ...REGISTRY[1], solanaMint: REGISTRY[0].solanaMint }]).success).toBe(false);
  });

  it("has avatar tiles with at least 4.5:1 text contrast", () => {
    for (const a of REGISTRY) expect(contrast(a.tile.bg, a.tile.fg), a.name).toBeGreaterThanOrEqual(4.5);
  });

  it("design token text pairs meet 4.5:1", () => {
    expect(contrast("#5B655F", "#F5F6F2")).toBeGreaterThanOrEqual(4.5); // muted on bg
    expect(contrast("#5B655F", "#FFFFFF")).toBeGreaterThanOrEqual(4.5); // muted on surface
    expect(contrast("#0B6B45", "#FFFFFF")).toBeGreaterThanOrEqual(4.5); // brand on surface
    expect(contrast("#0B6B45", "#E6F2EC")).toBeGreaterThanOrEqual(4.5); // brand on brand-soft
    expect(contrast("#B42318", "#FFFFFF")).toBeGreaterThanOrEqual(4.5); // down on surface
    expect(contrast("#6B3A06", "#FDF3E3")).toBeGreaterThanOrEqual(4.5); // warn
    expect(contrast("#5B655F", "#FDF3E3")).toBeGreaterThanOrEqual(4.5); // muted on warn-bg (fair price card)
    expect(contrast("#5B655F", "#E6F2EC")).toBeGreaterThanOrEqual(4.5); // muted on brand-soft
    expect(contrast("#5B655F", "#FDECEB")).toBeGreaterThanOrEqual(4.5); // muted on down-soft
    expect(contrast("#B42318", "#FDECEB")).toBeGreaterThanOrEqual(4.5); // down on down-soft
  });
});

describe("toQuote", () => {
  it("maps a real /simple/price entry", () => {
    expect(toQuote(simplePrice["apple-xstock"])).toEqual({
      priceUsd: 351.83,
      priceNgn: 477165,
      change24hPct: -0.4267303209073959,
      lastUpdatedAt: "2026-12-02T23:07:53.000Z",
    });
  });

  it("returns nulls, not made-up numbers, when CoinGecko has no entry", () => {
    expect(toQuote(undefined)).toEqual({ priceUsd: null, priceNgn: null, change24hPct: null, lastUpdatedAt: null });
  });
});

describe("About text", () => {
  it("every xStock has a plain description (CoinGecko's is the issuer's marketing quote)", async () => {
    const { REGISTRY } = await import("@/lib/assets/registry");
    for (const a of REGISTRY.filter((a) => a.kind !== "cash")) expect(a.about, a.id).toMatch(/^[A-Z]/);
  });
});

import { describe, expect, it } from "vitest";
import { exclusion, formatTicker, listing, matchRwa, neutralAbout, toDiscoveredAsset } from "@/lib/assets/catalog";
import snapshot from "@/lib/assets/catalog-snapshot.json";
import { LEVERAGED_NAME, REGISTRY } from "@/lib/assets/registry";
import type { CoinDetail, CoinMarket } from "@/lib/coingecko/types";

const PITCH =
  "\"For too long, investing has come with barriers. Borders. Brokers. Limitations.\n\nxStocks are tokenized stocks. They’re backed 1:1 by the underlying assets.\n\nxStocks enable easy access to 57 US Stocks and ETFs.\"";
const rwas = [
  { id: "circle-internet-group", symbol: "crcl", name: "Circle Internet Group", asset_type: "stock" as const },
  { id: "proshares-ultrapro-qqq", symbol: "tqqq", name: "ProShares UltraPro QQQ", asset_type: "etf" as const },
  { id: "visa-a", symbol: "v", name: "Visa A", asset_type: "stock" as const },
  { id: "visa-b", symbol: "v", name: "Visa B", asset_type: "stock" as const },
];
const market = (id: string, symbol: string, name: string) => ({ id, symbol, name }) as CoinMarket;
const detail = (description = PITCH, categories: string[] = []) => ({ categories, description: { en: description } }) as unknown as CoinDetail;
const MINT = "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1";

describe("catalog", () => {
  it("formats tickers the xStocks way", () => {
    expect(formatTicker("crclx")).toBe("CRCLx");
    expect(formatTicker("brk.bx")).toBe("BRK.Bx");
  });

  it("matches the underlying RWA only when exactly one has the ticker", () => {
    expect(matchRwa("crclx", rwas)?.id).toBe("circle-internet-group");
    expect(matchRwa("vx", rwas)).toBeNull(); // two candidates: no guess
    expect(matchRwa("zzzx", rwas)).toBeNull();
  });

  it("drops the issuer's pitch and falls back to a neutral line", () => {
    expect(neutralAbout(PITCH, "Circle Internet Group", "CRCL", "stock")).toBe(
      "Tracks the price of Circle Internet Group (CRCL) stock. Tokenized by xStocks on Solana.",
    );
    expect(neutralAbout("Coca-Cola makes soft drinks sold in over 200 countries. Buy now!", "Coca-Cola", "KO", "stock")).toBe(
      "Coca-Cola makes soft drinks sold in over 200 countries.",
    );
  });

  it("builds a discovered asset from CoinGecko data, and skips coins without a Solana mint", () => {
    const taken = new Set(REGISTRY.map((a) => a.id));
    const circle = toDiscoveredAsset(market("circle-xstock", "crclx", "Circle xStock"), MINT, detail(), rwas, taken);
    expect(circle).toMatchObject({ id: "circle", name: "Circle", ticker: "CRCLx", kind: "stock", solanaMint: MINT, rwaId: "circle-internet-group" });
    const tqqq = toDiscoveredAsset(market("tqqq-xstock", "tqqqx", "TQQQ xStock"), MINT, null, rwas, taken);
    expect(tqqq?.kind).toBe("etf");
    expect(toDiscoveredAsset(market("apple-xstock", "aaplx", "Apple xStock"), MINT, detail(), rwas, taken)?.id).toBe("apple-xstock"); // "apple" is taken
    expect(toDiscoveredAsset(market("eth-only-xstock", "ethx", "Eth xStock"), undefined, detail(), rwas, taken)).toBeNull();
  });

  it("lists curated assets always, and discovered ones only at $50k+ measured liquidity", () => {
    const [apple] = REGISTRY;
    const other = { ...apple, id: "circle" };
    expect(listing(apple, true, 10).listed).toBe(true);
    expect(listing(other, false, 50_000).listed).toBe(true);
    expect(listing(other, false, 49_999)).toEqual({ listed: false, reason: "Solana liquidity under $50k" });
    expect(listing(other, false, null)).toEqual({ listed: false, reason: "no Solana pools" });
    expect(listing(other, false, undefined)).toEqual({ listed: false, reason: "liquidity lookup failed" });
  });

  it("never lists leveraged or inverse products, caught by name", () => {
    for (const name of ["ProShares UltraPro QQQ", "Direxion Daily Semiconductor Bull 3X", "Tesla 2x xStock", "Nasdaq -1x Short", "Bear Market ETF", "MSTR 1.5x"]) {
      expect(LEVERAGED_NAME.test(name), name).toBe(true);
    }
    for (const name of ["S&P 500 xStock", "3M xStock", "Bullish", "Nasdaq 100", "Exxon Mobil xStock", "TQQQ xStock"]) {
      expect(LEVERAGED_NAME.test(name), name).toBe(false);
    }
    expect(exclusion({ id: "some-new-xstock", name: "Some xStock" }, "ProShares UltraPro S&P500")).toBe("excluded: leveraged or inverse product");
    expect(exclusion({ id: "tqqq-xstock", name: "TQQQ xStock" }, null)).toBe("excluded: leveraged fund");
    expect(exclusion({ id: "circle-xstock", name: "Circle xStock" }, "Circle Internet Group")).toBeNull();
  });

  it("ships a usable snapshot: curated first in order, STRC and DFDV last, nothing excluded listed", () => {
    const listed = snapshot.entries.filter((e) => e.listed).map((e) => e.asset.coingeckoId);
    expect(listed.slice(0, REGISTRY.length)).toEqual(REGISTRY.map((a) => a.coingeckoId));
    expect(listed.slice(-2)).toEqual(["strategy-pp-variable-xstock", "dfdv-xstock"]);
    expect(listed).not.toContain("tqqq-xstock");
    expect(listed).not.toContain("vida-global-xstock");
  });
});

describe("committed snapshot", () => {
  it("holds metadata only: no prices, volumes, market caps, liquidity figures or image URLs", () => {
    for (const e of snapshot.entries) expect(Object.keys(e).sort()).toEqual(["asset", "listed"]);
    const text = JSON.stringify({ entries: snapshot.entries.map((e) => ({ ...e, asset: { ...e.asset, about: "" } })), filtered: snapshot.filtered });
    // The only dollar amount allowed is the $50k threshold in the liquidity reason.
    expect(text.replaceAll("under $50k", "")).not.toMatch(/image|volume|market_?cap|liquidityUsd|price|https?:|\$\d/i);
  });
});

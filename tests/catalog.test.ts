import { describe, expect, it } from "vitest";
import { formatTicker, listing, matchRwa, neutralAbout, toDiscoveredAsset } from "@/lib/assets/catalog";
import { REGISTRY } from "@/lib/assets/registry";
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
    expect(listing(other, false, 49_999)).toEqual({ listed: false, reason: "$49k Solana liquidity (under $50k)" });
    expect(listing(other, false, null)).toEqual({ listed: false, reason: "no Solana pools" });
    expect(listing(other, false, undefined)).toEqual({ listed: false, reason: "liquidity lookup failed" });
  });
});

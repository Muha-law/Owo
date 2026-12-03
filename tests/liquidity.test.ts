import { describe, expect, it } from "vitest";
import { liquidityLabel, summarizePools } from "@/lib/liquidity/summary";
import type { OnchainPoolsResponse } from "@/lib/coingecko/types";
import pools from "./fixtures/onchain-pools-apple.json";

describe("liquidityLabel", () => {
  it("uses Deep over $1M, Okay from $100k to $1M, Thin under $100k", () => {
    expect(liquidityLabel(1_000_001)).toBe("Deep");
    expect(liquidityLabel(1_000_000)).toBe("Okay");
    expect(liquidityLabel(100_000)).toBe("Okay");
    expect(liquidityLabel(99_999.99)).toBe("Thin");
    expect(liquidityLabel(0)).toBe("Thin");
  });
});

describe("summarizePools (real AAPLx pools)", () => {
  it("sums the 5 largest pools by reserve and names the top DEX", () => {
    const s = summarizePools(pools as OnchainPoolsResponse);
    expect(s?.poolsCounted).toBe(5);
    expect(s?.totalUsd).toBeCloseTo(317_200.7725 + 260_807.9004 + 18_115.5151 + 17_224.9257 + 11_742.9052, 3);
    expect(s?.label).toBe("Okay");
    expect(s?.topDex).toBe("Raydium (CLMM)");
  });

  it("returns null when there are no usable pools", () => {
    expect(summarizePools({ data: [] })).toBeNull();
    const broken = { data: [{ ...pools.data[0], attributes: { ...pools.data[0].attributes, reserve_in_usd: null } }] };
    expect(summarizePools(broken as OnchainPoolsResponse)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { nairaShield } from "@/lib/naira/shield";

const DAY = 86_400_000;

describe("nairaShield", () => {
  it("prices the same dollars at the funding-date rate and today's, and says how the naira moved", () => {
    const points: [number, number][] = [[0, 1000], [DAY, 1100], [2 * DAY, 1250]];
    const s = nairaShield(points, DAY + 1, 10)!;
    expect(s.rateThen).toBe(1100);
    expect(s.rateNow).toBe(1250);
    expect(s.ngnThen).toBe(11_000);
    expect(s.ngnNow).toBe(12_500);
    expect(s.nairaChangePct).toBeCloseTo(-12, 5); // 1100/1250 - 1: each naira buys 12% fewer dollars
    expect(s.since).toEqual([[DAY, 1100], [2 * DAY, 1250]]);
  });
  it("uses the first point when the series starts after funding, and needs data and a balance", () => {
    expect(nairaShield([[DAY, 1100], [2 * DAY, 1100]], 0, 5)!.rateThen).toBe(1100);
    expect(nairaShield([[0, 1]], 0, 5)).toBeNull();
    expect(nairaShield([[0, 1], [1, 1]], 0, 0)).toBeNull();
  });
});

describe("addEarn", () => {
  it("adds Earn dollars to the totals and naira, with no 24h move of its own", async () => {
    const { addEarn } = await import("@/lib/portfolio/value");
    const t = addEarn({ valueUsd: 100, valueNgn: 135_000, change24hUsd: 10, change24hPct: 11.11, unpriced: 0 }, 50, 1360);
    expect(t.valueUsd).toBe(150);
    expect(t.valueNgn).toBe(135_000 + 68_000);
    expect(t.change24hUsd).toBe(10);
    expect(t.change24hPct).toBeCloseTo((10 / 140) * 100, 6);
    expect(addEarn({ valueUsd: 0, valueNgn: 0, change24hUsd: 0, change24hPct: null, unpriced: 0 }, 5, null).valueNgn).toBe(0);
  });
});

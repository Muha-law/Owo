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

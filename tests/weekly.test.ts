import { describe, expect, it } from "vitest";
import { dividendSharesInWindow, weeklyRecap } from "@/lib/weekly/recap";

const DAY = 86_400_000;
const NOW = 100 * DAY;
const base = { now: NOW, joinedAt: null, earnUsd: 0, aprPercent: null, rates: [] as [number, number][], tradeTimes: [] as number[] };

describe("weeklyRecap", () => {
  it("prices today's holdings at the window start and now, and names the biggest mover", () => {
    const r = weeklyRecap({
      ...base,
      holdings: [
        { id: "nvidia", name: "Nvidia", amount: 1, prices: [[NOW - 8 * DAY, 90], [NOW - 7 * DAY, 100], [NOW, 110]], dividendShares: 0 },
        { id: "apple", name: "Apple", amount: 2, prices: [[NOW - 7 * DAY, 50], [NOW, 49]], dividendShares: 0.01 },
        { id: "usdc", name: "US Dollar", amount: 100, prices: [[NOW - 7 * DAY, 1], [NOW, 1]], dividendShares: 0 },
      ],
      rates: [[NOW - 7 * DAY, 1300], [NOW, 1400]],
      tradeTimes: [NOW - 8 * DAY, NOW - DAY, NOW - 2 * DAY],
    });
    expect(r.sinceJoined).toBe(false);
    expect(r.portfolioPct).toBeCloseTo((308 / 300 - 1) * 100, 9);
    expect(r.driver).toMatchObject({ id: "nvidia", usd: 10 });
    expect(r.driver!.pct).toBeCloseTo(10, 9);
    expect(r.nairaPct).toBeCloseTo((1300 / 1400 - 1) * 100, 9); // the naira weakened
    expect(r.nairaGain).toBeCloseTo(308 * 100, 9);
    expect(r.dividendsUsd).toBeCloseTo(0.49, 9);
    expect(r.trades).toBe(2);
  });
  it("uses the join date for new wallets, counts Earn without a move, and labels nothing it can't compute", () => {
    const r = weeklyRecap({ ...base, joinedAt: NOW - 2 * DAY, holdings: [], earnUsd: 365, aprPercent: 10 });
    expect(r.sinceJoined).toBe(true);
    expect(r.start).toBe(NOW - 2 * DAY);
    expect(r.portfolioPct).toBe(0);
    expect(r.earnEstimateUsd).toBeCloseTo(0.2, 9); // 365 × 10% × 2 days / 365
    expect(r.nairaPct).toBeNull();
    expect(weeklyRecap({ ...base, holdings: [] }).portfolioPct).toBeNull();
  });
});

describe("dividendSharesInWindow", () => {
  const u = { raw: "100000000", decimals: 8, multiplier: 1.004, multiplierSince: NOW - DAY, previousMultiplier: 1.003 };
  it("counts a multiplier rise inside the window for a holding bought before it", () => {
    expect(dividendSharesInWindow(u, NOW - 7 * DAY, NOW - 30 * DAY)).toBeCloseTo(0.001, 12);
  });
  it("is 0 outside the window, after a later buy, for splits or unknown history", () => {
    expect(dividendSharesInWindow(u, NOW - DAY / 2, null)).toBe(0);
    expect(dividendSharesInWindow(u, NOW - 7 * DAY, NOW - DAY / 2)).toBe(0);
    expect(dividendSharesInWindow({ ...u, multiplier: 4, previousMultiplier: 1 }, NOW - 7 * DAY, null)).toBe(0);
    expect(dividendSharesInWindow({ ...u, previousMultiplier: null }, NOW - 7 * DAY, null)).toBe(0);
  });
});

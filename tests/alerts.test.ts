import { describe, expect, it } from "vitest";
import { alertMessage, NewAlert, type Alert } from "@/lib/alerts/rules";

const base = { id: "a1", user: "u1", createdAt: 0 };
const market = { prices: { nvidia: 180 }, ngnPerUsd: 1360, apr: 3.6 };

describe("alertMessage", () => {
  it("fires price and naira alerts once the level is crossed", () => {
    const above: Alert = { ...base, type: "price", assetId: "nvidia", assetName: "Nvidia", direction: "above", value: 175 };
    expect(alertMessage(above, market)?.title).toBe("Nvidia is above $175");
    expect(alertMessage({ ...above, value: 200 }, market)).toBeNull();
    expect(alertMessage({ ...above, direction: "below", value: 200 }, market)?.url).toBe("/asset/nvidia");
    expect(alertMessage({ ...base, type: "fx", direction: "above", value: 1350 }, market)?.title).toBe("$1 is above ₦1,350");
    expect(alertMessage({ ...base, type: "fx", direction: "below", value: 1350 }, market)).toBeNull();
  });
  it("fires an Earn rate alert on a move of at least the chosen points, either way", () => {
    const apr: Alert = { ...base, type: "apr", value: 0.5, baseline: 3.0 };
    expect(alertMessage(apr, market)?.title).toBe("Earn rate up to 3.60%");
    expect(alertMessage(apr, { ...market, apr: 2.4 })?.title).toBe("Earn rate down to 2.40%");
    expect(alertMessage(apr, { ...market, apr: 3.3 })).toBeNull();
  });
  it("never fires on missing data", () => {
    expect(alertMessage({ ...base, type: "price", assetId: "apple", direction: "above", value: 1 }, market)).toBeNull();
    expect(alertMessage({ ...base, type: "fx", direction: "above", value: 1 }, { ...market, ngnPerUsd: null })).toBeNull();
  });
});

describe("NewAlert", () => {
  it("accepts valid alerts and refuses bad input", () => {
    expect(NewAlert.safeParse({ type: "price", assetId: "nvidia", direction: "below", value: 150 }).success).toBe(true);
    expect(NewAlert.safeParse({ type: "price", assetId: "<b>x</b>", direction: "below", value: 150 }).success).toBe(false);
    expect(NewAlert.safeParse({ type: "fx", direction: "above", value: -1 }).success).toBe(false);
    expect(NewAlert.safeParse({ type: "fx", direction: "sideways", value: 1 }).success).toBe(false);
    expect(NewAlert.safeParse({ type: "apr", value: 0 }).success).toBe(false);
  });
});

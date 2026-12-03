import { describe, expect, it } from "vitest";
import { formatHolding, formatMoney, formatPct } from "@/lib/format";

describe("formatMoney", () => {
  it("formats USD with cents and NGN in whole naira", () => {
    expect(formatMoney(1234.5, "USD")).toBe("$1,234.50");
    expect(formatMoney(1_676_438.6, "NGN")).toBe("₦1,676,439");
  });
  it("shows a dash for missing values instead of inventing one", () => {
    expect(formatMoney(null, "USD")).toBe("–");
    expect(formatMoney(undefined, "NGN")).toBe("–");
  });
});

describe("formatHolding", () => {
  it("shows shares for stocks, ETFs and gold, and dollars for USDC", () => {
    expect(formatHolding(1.3149, "stock", "AAPLx")).toBe("1.31 shares");
    expect(formatHolding(0.0042156, "etf", "SPYx")).toBe("0.00422 shares");
    expect(formatHolding(2, "commodity", "GLDx")).toBe("2.00 shares");
    expect(formatHolding(420, "cash", "USDC")).toBe("420.00 USDC");
  });
});

describe("formatPct", () => {
  it("uses a real minus sign", () => {
    expect(formatPct(-1.234)).toBe("−1.23%");
    expect(formatPct(0.5)).toBe("+0.50%");
  });
});

import { describe, expect, it } from "vitest";
import { issuerPage } from "@/lib/assets/issuerPage";

describe("issuerPage", () => {
  it("links xStocks to their Backed product page, with the checked exceptions, and nothing else", () => {
    expect(issuerPage({ id: "apple", coingeckoId: "apple-xstock", issuerId: "xstocks-ecosystem" })).toBe("https://assets.backed.fi/products/apple-xstock");
    expect(issuerPage({ id: "amazon", coingeckoId: "amazon-xstock", issuerId: "xstocks-ecosystem" })).toBe("https://assets.backed.fi/products/amazon-com-xstock");
    expect(issuerPage({ id: "usdc", coingeckoId: "usd-coin", issuerId: undefined })).toBeNull();
  });
});

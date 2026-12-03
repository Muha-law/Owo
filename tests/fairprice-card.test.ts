import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FairPriceCard } from "@/components/asset/FairPriceCard";
import type { FairPrice } from "@/lib/fairprice/service";

const base = {
  id: "circle",
  xstock: { coingeckoId: "circle-xstock", priceUsd: 46.5, lastUpdatedAt: null },
  reference: null,
  result: { status: "unverified", diffPct: null, direction: null },
} as const;
const render = (fp: Partial<FairPrice>) =>
  renderToStaticMarkup(createElement(FairPriceCard, { fairPrice: { ...base, noReference: false, ...fp } as FairPrice, marketOpen: true }));

describe("FairPriceCard", () => {
  it("says there's no independent reference when none exists, and never 'passed'", () => {
    const html = render({ noReference: true });
    expect(html).toContain("No independent price reference for this stock");
    expect(html).not.toMatch(/passed|Can&#x27;t verify/);
  });

  it("says it can't verify right now when the reference call failed", () => {
    const html = render({ noReference: false });
    expect(html).toContain("Can&#x27;t verify price right now");
    expect(html).not.toMatch(/No independent price reference|passed/);
  });
});

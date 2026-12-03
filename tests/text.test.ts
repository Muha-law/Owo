import { describe, expect, it } from "vitest";
import { excerpt, toPlainText } from "@/lib/text/description";
import { rangeChange } from "@/lib/chart/change";
import paxg from "./fixtures/coins-pax-gold-description.json";

describe("toPlainText", () => {
  it("strips tags, keeps link text and paragraphs, decodes entities", () => {
    const html = 'Apple &amp; co.<br>See <a href="https://x.com">the&nbsp;site</a>.\r\n\r\n\r\n<p>Next &#8212; &#x2019;ok&#39;</p>';
    expect(toPlainText(html)).toBe("Apple & co.\nSee the site.\n\nNext — ’ok'");
  });

  it("leaves unknown and out-of-range entities alone", () => {
    expect(toPlainText("a &bogus; b &#99999999;")).toBe("a &bogus; b &#99999999;");
  });

  it("returns empty for empty input", () => {
    expect(toPlainText("")).toBe("");
  });
});

describe("excerpt", () => {
  it("keeps short text whole", () => {
    expect(excerpt("Short text.", 50)).toEqual({ text: "Short text.", truncated: false });
  });

  it("cuts at a word boundary with an ellipsis", () => {
    expect(excerpt("one two three four", 9)).toEqual({ text: "one two…", truncated: true });
  });

  it("truncates a real CoinGecko description to about 3 lines", () => {
    const { text, truncated } = excerpt(toPlainText(paxg.description.en));
    expect(truncated).toBe(true);
    expect(text.length).toBeLessThanOrEqual(181);
    expect(text.endsWith("…")).toBe(true);
  });
});

describe("rangeChange", () => {
  it("uses the first and last points", () => {
    const c = rangeChange([
      [1, 100],
      [2, 90],
      [3, 110],
    ]);
    expect(c?.abs).toBeCloseTo(10);
    expect(c?.pct).toBeCloseTo(10);
  });

  it("handles a drop", () => {
    expect(rangeChange([[1, 200], [2, 150]])).toEqual({ abs: -50, pct: -25 });
  });

  it("returns null with fewer than 2 points or a zero start", () => {
    expect(rangeChange([])).toBeNull();
    expect(rangeChange([[1, 5]])).toBeNull();
    expect(rangeChange([[1, 0], [2, 5]])).toBeNull();
  });
});

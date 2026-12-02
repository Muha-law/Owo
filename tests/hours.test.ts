import { describe, expect, it } from "vitest";
import { isNyseOpen } from "@/lib/market/hours";

const at = (iso: string) => isNyseOpen(new Date(iso));

describe("isNyseOpen (December = EST, UTC-5)", () => {
  it("opens at 9:30 New York time on a weekday", () => {
    expect(at("2026-12-07T14:29:00Z")).toBe(false); // Mon 09:29
    expect(at("2026-12-07T14:30:00Z")).toBe(true); // Mon 09:30
  });

  it("closes at 16:00", () => {
    expect(at("2026-12-07T20:59:00Z")).toBe(true); // Mon 15:59
    expect(at("2026-12-07T21:00:00Z")).toBe(false); // Mon 16:00
  });

  it("is closed on Friday after the close", () => {
    expect(at("2026-12-04T21:30:00Z")).toBe(false); // Fri 16:30
  });

  it("is closed on the weekend", () => {
    expect(at("2026-12-05T16:00:00Z")).toBe(false); // Sat 11:00
    expect(at("2026-12-06T16:00:00Z")).toBe(false); // Sun 11:00
  });

  it("is closed at midnight", () => {
    expect(at("2026-12-08T05:00:00Z")).toBe(false); // Tue 00:00
  });

  it("follows daylight saving time (July = EDT, UTC-4)", () => {
    expect(at("2026-07-08T13:29:00Z")).toBe(false); // Wed 09:29
    expect(at("2026-07-08T13:30:00Z")).toBe(true); // Wed 09:30
  });
});

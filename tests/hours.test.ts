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

describe("NYSE holidays and early closes (official 2026–2027 calendar)", () => {
  it("is closed all day on holidays, including observed dates", () => {
    expect(at("2026-11-26T16:00:00Z")).toBe(false); // Thanksgiving 2026, 11:00 ET
    expect(at("2026-07-03T15:00:00Z")).toBe(false); // Independence Day observed (Fri), 11:00 EDT
    expect(at("2027-06-18T15:00:00Z")).toBe(false); // Juneteenth observed
    expect(at("2027-12-24T16:00:00Z")).toBe(false); // Christmas observed
    expect(at("2027-03-26T15:00:00Z")).toBe(false); // Good Friday
  });

  it("closes at 1:00 p.m. on early-close days", () => {
    expect(at("2026-11-27T17:59:00Z")).toBe(true); // day after Thanksgiving, 12:59 ET
    expect(at("2026-11-27T18:00:00Z")).toBe(false); // 13:00 ET
    expect(at("2026-12-24T17:30:00Z")).toBe(true); // Christmas Eve 12:30
    expect(at("2026-12-24T18:30:00Z")).toBe(false);
    expect(at("2027-11-26T18:00:00Z")).toBe(false);
  });

  it("opens normally on the days around them", () => {
    expect(at("2026-11-25T20:30:00Z")).toBe(true); // Wed before Thanksgiving, 15:30
    expect(at("2026-12-28T15:00:00Z")).toBe(true); // Mon after Christmas
  });
});

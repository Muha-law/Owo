import { describe, expect, it } from "vitest";
import { byDay } from "@/components/activity/ActivityView";

describe("Activity day groups", () => {
  it("labels today and yesterday, dates otherwise, and keeps undated items apart", () => {
    const now = new Date(2026, 11, 4, 15, 0);
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
    const items = [{ time: at(4, 9) }, { time: at(4, 1) }, { time: at(3, 22) }, { time: at(1, 12) }, { time: null }];
    expect(byDay(items, now).map((g) => [g.label, g.items.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
      ["1 Dec 2026", 1],
      ["Date unknown", 1],
    ]);
  });
});

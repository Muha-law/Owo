import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pollWhileVisible } from "@/lib/poll";

class FakeDoc extends EventTarget {
  hidden = false;
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("pollWhileVisible", () => {
  it("runs now and every interval while visible", () => {
    const task = vi.fn();
    pollWhileVisible(task, 30_000, new FakeDoc() as unknown as Document); // FakeDoc covers the 3 members used
    expect(task).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it("pauses while hidden and refreshes straight away on return", () => {
    const doc = new FakeDoc();
    const task = vi.fn();
    pollWhileVisible(task, 30_000, doc as unknown as Document);
    doc.setHidden(true);
    vi.advanceTimersByTime(120_000);
    expect(task).toHaveBeenCalledTimes(1);
    doc.setHidden(false);
    expect(task).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(30_000);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it("does not start while the tab begins hidden, and cleanup stops everything", () => {
    const doc = new FakeDoc();
    doc.hidden = true;
    const task = vi.fn();
    const stop = pollWhileVisible(task, 30_000, doc as unknown as Document);
    expect(task).not.toHaveBeenCalled();
    doc.setHidden(false);
    stop();
    doc.setHidden(false);
    vi.advanceTimersByTime(120_000);
    expect(task).toHaveBeenCalledTimes(1);
  });
});

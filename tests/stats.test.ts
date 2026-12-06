import { describe, expect, it } from "vitest";
import { GET as adminGet, POST as adminPost } from "@/app/api/admin/stats/route";
import { adminIds } from "@/lib/auth/admin";
import { FLAG_DEFAULTS, isFlag, readFlags, setFlag } from "@/lib/flags";
import { count, countOnce, markActive, readStats } from "@/lib/stats/store";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 7, 12);

describe("stats counters (in memory)", () => {
  it("adds totals and dollar volume, and a last-7-days window that drops older days", async () => {
    await count("buys", 10, now);
    await count("buys", 2.5, now - 2 * DAY);
    await count("buys", 100, now - 9 * DAY); // outside the 7-day window
    const s = await readStats(now);
    expect(s.total.buys).toBe(3);
    expect(s.total.buys_usd).toBe(112.5);
    expect(s.last7.buys).toBe(2);
    expect(s.last7.buys_usd).toBe(12.5);
  });
  it("counts a sign-up or first deposit once per id, storing only a hash", async () => {
    expect(await countOnce("signups", "did:privy:a", now)).toBe(true);
    expect(await countOnce("signups", "did:privy:a", now)).toBe(false);
    expect(await countOnce("signups", "did:privy:b", now)).toBe(true);
    expect((await readStats(now)).total.signups).toBe(2);
  });
  it("counts active wallets over 7 and 30 days, each wallet once", async () => {
    await markActive("walletA", now);
    await markActive("walletA", now - DAY);
    await markActive("walletB", now - 20 * DAY);
    const s = await readStats(now);
    expect(s.active7).toBe(1);
    expect(s.active30).toBe(2);
  });
});

describe("feature flags", () => {
  it("default off, flip at runtime, unknown names refused", async () => {
    expect(FLAG_DEFAULTS.payday_enabled).toBe(false);
    expect((await readFlags()).payday_enabled).toBe(false);
    await setFlag("payday_enabled", true);
    expect((await readFlags()).payday_enabled).toBe(true);
    await setFlag("payday_enabled", false);
    expect(isFlag("payday_enabled")).toBe(true);
    expect(isFlag("toString")).toBe(false);
  });
});

describe("admin gate", () => {
  it("reads ADMIN_USER_IDS as a trimmed list; empty means nobody", () => {
    expect([...adminIds({ ADMIN_USER_IDS: " did:privy:x , did:privy:y,," })]).toEqual(["did:privy:x", "did:privy:y"]);
    expect(adminIds({}).size).toBe(0);
  });
  it("answers 404 without a logged-in admin, for reads and flag changes", async () => {
    expect((await adminGet(new Request("http://t/api/admin/stats"))).status).toBe(404);
    const post = new Request("http://t/api/admin/stats", { method: "POST", body: JSON.stringify({ flag: "payday_enabled", on: true }) });
    expect((await adminPost(post)).status).toBe(404);
    expect((await readFlags()).payday_enabled).toBe(false);
  });
});

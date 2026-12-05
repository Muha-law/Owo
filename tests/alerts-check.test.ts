import { beforeEach, describe, expect, it, vi } from "vitest";

const sendPush = vi.fn();
vi.mock("@/lib/alerts/push", () => ({ sendPush: (...a: unknown[]) => sendPush(...a) }));
vi.mock("@/lib/coingecko/prices", () => ({
  getSimplePrices: async () => ({ "nvidia-xstock": { usd: 180 }, "usd-coin": { usd: 1, ngn: 1360 } }),
}));
vi.mock("@/lib/assets/catalog", () => ({
  findKnownAsset: async (id: string) => (id === "nvidia" ? { id, name: "Nvidia", kind: "stock", coingeckoId: "nvidia-xstock" } : undefined),
}));
vi.mock("@/lib/earn/lend", () => ({ getEarnApr: async () => 3.2 }));

const SECRET = "test-secret-1234567890";
const check = async (auth = `Bearer ${SECRET}`) => {
  const { GET } = await import("@/app/api/alerts/check/route");
  return GET(new Request("http://x/api/alerts/check", { headers: { authorization: auth } }));
};

describe("scheduled alert check", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("KV_REST_API_URL", "");
    sendPush.mockReset();
  });

  it("refuses calls without the cron secret", async () => {
    expect((await check("Bearer wrong")).status).toBe(401);
  });

  it("sends fired alerts once to the user's devices, removes them, and drops gone subscriptions", async () => {
    const store = await import("@/lib/alerts/store");
    const fired = await store.addAlert({ user: "u1", type: "price", assetId: "nvidia", assetName: "Nvidia", direction: "above", value: 170 });
    const waiting = await store.addAlert({ user: "u1", type: "fx", direction: "above", value: 2000 });
    await store.saveSub({ user: "u1", sub: { endpoint: "https://push.example/a", keys: { p256dh: "k", auth: "a" } } });
    await store.saveSub({ user: "u1", sub: { endpoint: "https://push.example/gone", keys: { p256dh: "k", auth: "a" } } });
    await store.saveSub({ user: "u2", sub: { endpoint: "https://push.example/other", keys: { p256dh: "k", auth: "a" } } });
    sendPush.mockImplementation(async (s: { sub: { endpoint: string } }) => (s.sub.endpoint.endsWith("gone") ? "gone" : "sent"));

    const res = await check();
    expect(await res.json()).toEqual({ checked: 2, fired: 1, sent: 1 });
    expect(sendPush).toHaveBeenCalledTimes(2); // u1's two devices, never u2's
    expect(sendPush.mock.calls[0][1]).toMatchObject({ title: "Nvidia is above $170", url: "/asset/nvidia" });
    expect((await store.allAlerts()).map((a) => a.id)).toEqual([waiting.id]);
    expect((await store.allSubs()).map((s) => s.sub.endpoint).sort()).toEqual(["https://push.example/a", "https://push.example/other"]);
    expect(await store.claimAlert(fired.id)).toBe(0); // already claimed: a second run can't send it again
  });
});

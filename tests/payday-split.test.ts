import { afterEach, describe, expect, it, vi } from "vitest";
import { runLeg } from "@/components/payday/runLeg";
import { groupSplits, planSplit, SplitRule } from "@/lib/payday/split";
import type { TradeQuote } from "@/lib/trade/quote";

vi.mock("@/lib/auth/requestUser", () => ({ userOf: async (r: Request) => r.headers.get("authorization"), walletOf: async () => null }));
vi.mock("@/lib/flags", () => ({ flagOn: async () => true }));

describe("split rule and plan", () => {
  it("needs whole percents totalling 100, each destination once", () => {
    const ok = (...legs: [string, number][]) => SplitRule.safeParse(legs.map(([to, pct]) => ({ to, pct }))).success;
    expect(ok(["cash", 50], ["earn", 50])).toBe(true);
    expect(ok(["cash", 50], ["earn", 49])).toBe(false);
    expect(ok(["earn", 50], ["earn", 50])).toBe(false);
    expect(ok(["cash", 50.5], ["earn", 49.5])).toBe(false);
    expect(ok(["cash", 110], ["earn", -10])).toBe(false);
  });

  it("rounds down, skips legs under $0.50, caps buys (not Earn) at $500", () => {
    const rule = [{ to: "apple", pct: 50 }, { to: "earn", pct: 33 }, { to: "gold", pct: 5 }, { to: "cash", pct: 12 }];
    expect(planSplit(5.000001, rule).map((l) => [l.to, l.raw, l.skipped])).toEqual([["apple", "2500000", false], ["earn", "1650000", false], ["gold", "250000", true]]);
    expect(planSplit(10, rule)[2]).toMatchObject({ raw: "500000", skipped: false }); // exactly $0.50 runs
    expect(planSplit(2000, rule).map((l) => [l.raw, l.capped])).toEqual([["500000000", true], ["660000000", false], ["100000000", false]]);
  });
});

describe("Activity grouping", () => {
  it("gathers a payment's legs into one entry and leaves the rest alone", () => {
    const items = ["c", "b", "x", "a"].map((signature, i) => ({ signature, time: 10 - i }));
    const leg = (signature: string | null) => ({ status: "success" as const, signature, at: 0 });
    const out = groupSplits(items, [{ id: "r1", paid: { usd: 5 }, split: { rule: [], legs: { apple: leg("a"), earn: leg("b"), gold: leg(null) } } }]);
    expect(out.map((e) => e.split?.items.map((i) => i.signature) ?? e.item?.signature)).toEqual(["c", ["b", "a"], "x"]);
    expect(out[1].split?.usd).toBe(5);
  });
});

describe("split route", () => {
  it("claims each leg once, only for the owner and the planned amount, and never reopens a signed leg", async () => {
    const { newId, newReference, saveRequest, saveRule } = await import("@/lib/payday/store");
    const { POST, PATCH } = await import("@/app/api/payday/[id]/split/route");
    const id = newId();
    const paid = { signature: "s", usd: 5, at: 0, ngnPerUsd: null };
    await saveRequest({ id, user: "ada", wallet: "w", name: "Ada", cents: 500, description: "x", reference: newReference(), createdAt: 0, paid });
    await saveRule("ada", [{ to: "earn", pct: 50 }, { to: "apple", pct: 45 }, { to: "gold", pct: 5 }]);
    const call = async (h: typeof POST, body: object, user = "ada") =>
      (await h(new Request("http://x", { method: "POST", headers: { authorization: user }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) })).status;
    const earn = { to: "earn", raw: "2500000" };

    expect(await call(POST, earn, "bob")).toBe(404);
    expect(await call(POST, { ...earn, raw: "5000000" })).toBe(409);
    expect(await call(POST, { to: "gold", raw: "250000" })).toBe(409); // under the minimum
    expect(await call(POST, earn)).toBe(204);
    expect(await call(POST, earn)).toBe(409); // a second tab
    expect(await call(PATCH, { to: "earn", status: "released" })).toBe(204); // never signed
    expect(await call(POST, earn)).toBe(204);
    expect(await call(PATCH, { to: "earn", status: "pending", signature: null })).toBe(204);
    expect(await call(PATCH, { to: "earn", status: "released" })).toBe(409);
    await saveRule("ada", [{ to: "apple", pct: 100 }]); // a new rule can't spend this payment again
    expect(await call(POST, { to: "apple", raw: "5000000" })).toBe(409);
    expect(await call(POST, { to: "apple", raw: "2250000" })).toBe(204);
  });
});

describe("runLeg", () => {
  afterEach(() => vi.restoreAllMocks());
  const leg = { to: "apple", raw: "2500000" };
  const quote = (shares: number) => ({ usd: 2.5, shares, minReceived: shares * 0.995, requestId: "r", problem: null, built: { transaction: "AQID" } }) as unknown as TradeQuote;

  /** Runs one leg against fake routes; `log` is the order things happened in. */
  async function run(o: { built?: number; claim?: number; sign?: () => Promise<Uint8Array>; execute?: () => Response } = {}) {
    const log: string[] = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const execute = String(url).includes("/execute");
      log.push(execute ? "send" : "build");
      return execute ? (o.execute?.() ?? Response.json({ status: "success", signature: "S" })) : Response.json(quote(o.built ?? 1));
    });
    const outcome = await runLeg(leg, quote(1), {
      address: "w",
      sign: async (t) => (log.push("sign"), o.sign ? o.sign() : t),
      record: async (method, body) => (log.push(method === "POST" ? "claim" : (body as { status: string }).status), new Response(null, { status: method === "POST" ? (o.claim ?? 204) : 204 })),
    });
    return { outcome, log };
  }

  it("builds, claims, signs, sends, records: once each", async () => {
    const { outcome, log } = await run();
    expect(log).toEqual(["build", "claim", "sign", "send", "success"]);
    expect(outcome).toMatchObject({ signed: true, status: "success", signature: "S" });
  });
  it("never signs at a worse price than the one confirmed, or a leg already claimed", async () => {
    expect((await run({ built: 0.99 })).log).toEqual(["build"]);
    expect((await run({ claim: 409 })).log).toEqual(["build", "claim"]);
  });
  it("frees the leg when the user cancels, and says so", async () => {
    const { outcome, log } = await run({ sign: () => Promise.reject(new Error("User rejected the request")) });
    expect(log).toEqual(["build", "claim", "sign", "released"]);
    expect(outcome).toMatchObject({ signed: false, rejected: true });
  });
  it("treats a lost or unclear answer after signing as pending, with no second send", async () => {
    const lost = () => { throw new Error("offline"); };
    expect((await run({ execute: lost })).log).toEqual(["build", "claim", "sign", "send", "pending"]);
    expect((await run({ execute: () => new Response(null, { status: 502 }) })).log.at(-1)).toBe("pending");
    expect((await run({ execute: () => Response.json({ status: "failed", error: "unknown", signature: null }) })).log.at(-1)).toBe("pending");
    expect((await run({ execute: () => Response.json({ status: "failed", error: "slippage", signature: null }) })).log.at(-1)).toBe("failed");
    expect((await run({ execute: () => new Response(null, { status: 429 }) })).log.at(-1)).toBe("failed");
  });
});

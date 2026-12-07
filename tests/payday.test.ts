import { beforeEach, describe, expect, it, vi } from "vitest";
import { USDC_MINT } from "@/lib/trade/config";

const rpc = vi.fn();
vi.mock("@/lib/solana/balances", async (original) => ({ ...(await original<object>()), rpc: (...a: unknown[]) => rpc(...a) }));
vi.mock("@/lib/coingecko/charts", () => ({ getNairaHistory: async () => [[Date.UTC(2026, 11, 6, 12), 1500]] }));
vi.mock("@/lib/auth/requestUser", () => ({ userOf: async (r: Request) => r.headers.get("authorization")?.slice(7) || null, walletOf: async (r: Request) => r.headers.get("privy-id-token"), identityTokens: () => [] }));
const sendPush = vi.fn(async () => "sent");
vi.mock("@/lib/alerts/push", () => ({ sendPush: (...a: unknown[]) => sendPush(...(a as [])) }));

const { checkPayment, payUrl, toCents, dollars } = await import("@/lib/payday/request");
const { claimPaid, newId, newReference, saveRequest, getRequest } = await import("@/lib/payday/store");
const { settle } = await import("@/lib/payday/settle");
const { readStats } = await import("@/lib/stats/store");
const { setFlag } = await import("@/lib/flags");

// Generated keys only, never real wallets.
const wallet = newReference();
const other = newReference();
const FAKE_MINT = newReference();
const bal = (owner: string, amount: number, mint = USDC_MINT) => ({ owner, mint, uiTokenAmount: { amount: String(amount) } });
const tx = (pre: ReturnType<typeof bal>[], post: ReturnType<typeof bal>[], err: unknown = null, signature = "sig") => ({
  blockTime: Date.UTC(2026, 11, 6, 12) / 1000,
  transaction: { signatures: [signature] },
  meta: { err, preTokenBalances: pre, postTokenBalances: post },
});
const req = { wallet, cents: 500 }; // $5.00 = 5_000_000 base units

describe("checkPayment", () => {
  it("accepts the exact amount or more, to the recipient, in USDC", () => {
    expect(checkPayment(tx([bal(wallet, 1_000_000)], [bal(wallet, 6_000_000)]), req)).toEqual({ ok: true, raw: BigInt(5_000_000) });
    expect(checkPayment(tx([], [bal(wallet, 7_000_000)]), req).ok).toBe(true); // new token account: no pre balance
  });
  it("rejects the wrong mint", () => {
    expect(checkPayment(tx([bal(wallet, 0, FAKE_MINT)], [bal(wallet, 5_000_000, FAKE_MINT)]), req)).toEqual({ ok: false, reason: "not_received" });
  });
  it("rejects a short amount", () => {
    expect(checkPayment(tx([bal(wallet, 0)], [bal(wallet, 4_990_000)]), req)).toEqual({ ok: false, reason: "short" });
  });
  it("rejects the wrong recipient", () => {
    expect(checkPayment(tx([bal(other, 0)], [bal(other, 5_000_000)]), req)).toEqual({ ok: false, reason: "not_received" });
  });
  it("rejects a failed transaction", () => {
    expect(checkPayment(tx([bal(wallet, 0)], [bal(wallet, 5_000_000)], { InstructionError: [0, "x"] }), req).ok).toBe(false);
  });
});

describe("Solana Pay URL", () => {
  it("encodes amount as a plain decimal and text fields with encodeURIComponent", () => {
    expect(toCents("25")).toBe(2500);
    expect(toCents("0.5")).toBe(50);
    expect(dollars(5)).toBe("0.05");
    const url = payUrl({ id: "abc", wallet, cents: 1250, reference: "ref", name: "Ada O", description: "Logo & site" });
    expect(url).toBe(`solana:${wallet}?amount=12.50&spl-token=${USDC_MINT}&reference=ref&label=Ada%20O&message=Logo%20%26%20site&memo=owo%3Aabc`);
  });
});

describe("marking paid", () => {
  it("claims a request once, and one signature never pays two requests", async () => {
    const [a, b] = [newId(), newId()];
    expect(await claimPaid(a, "sig-1")).toBe("won");
    expect(await claimPaid(a, "sig-2")).toBe("paid");
    expect(await claimPaid(b, "sig-1")).toBe("used");
    expect(await claimPaid(b, "sig-3")).toBe("won");
  });

  it("finds the real payment behind more than a page of junk, marks it paid once, notifies once (duplicate payment)", async () => {
    const r = { id: newId(), user: "did:privy:test", wallet, name: "Ada", cents: 500, description: "Lunch", reference: newReference(), createdAt: Date.now() };
    await saveRequest(r);
    const { saveSub } = await import("@/lib/alerts/store");
    await saveSub({ user: r.user, sub: { endpoint: "https://push.example/ada", keys: { p256dh: "k", auth: "a" } } });
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    const junk = Array.from({ length: 150 }, (_, i) => tx([bal(wallet, 0)], [bal(wallet, 10_000)], null, `junk${i}`)); // $0.01 carrying the public reference
    const all = [...junk, tx([bal(wallet, 0)], [bal(wallet, 5_000_000)], null, "real"), tx([bal(wallet, 5_000_000)], [bal(wallet, 10_000_000)], null, "again")]; // paid twice
    let visible = junk;
    rpc.mockImplementation(async (method: string, [, o]: [string, { paginationToken?: string; limit: number }]) => {
      if (method === "getSignaturesForAddress") return [{ signature: visible.at(-1)!.transaction.signatures[0] }];
      const from = Number(o.paginationToken ?? 0);
      return { data: visible.slice(from, from + o.limit), paginationToken: from + o.limit < visible.length ? String(from + o.limit) : null };
    });
    expect((await settle(r)).paid).toBeUndefined();
    rpc.mockClear();
    await settle(r);
    expect(rpc).toHaveBeenCalledTimes(1); // nothing new since: only the cheap check
    visible = all;
    const before = (await readStats()).total.payday_paid ?? 0;
    const paid = await settle(r);
    expect(paid.paid).toMatchObject({ signature: "real", usd: 5, ngnPerUsd: 1500 });
    expect(await settle((await getRequest(r.id))!)).toMatchObject({ paid: { signature: "real" } });
    expect(await settle(r)).toMatchObject({ paid: { signature: "real" } }); // a stale copy: the claim still holds
    await new Promise((ok) => setTimeout(ok, 0));
    expect((await readStats()).total.payday_paid).toBe(before + 1);
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(sendPush.mock.calls[0]).toContainEqual({ title: "You got paid", body: "You got paid $5.00 for Lunch (≈ ₦7,500)", url: `/payday/${r.id}` });
  });
});

describe("routes", () => {
  const create = async (user = "did:privy:limit", verified: string | null = wallet) => {
    const { POST } = await import("@/app/api/payday/route");
    const body = JSON.stringify({ amount: "5", description: "Lunch", name: "Ada", wallet: other }); // a client address is ignored
    return POST(new Request("http://x/api/payday", { method: "POST", headers: { authorization: `Bearer ${user}`, "x-forwarded-for": user, ...(verified && { "privy-id-token": verified }) }, body }));
  };
  beforeEach(() => setFlag("payday_enabled", true));

  it("are 404 while Payday is off", async () => {
    await setFlag("payday_enabled", false);
    expect((await create()).status).toBe(404);
    const { GET } = await import("@/app/api/pay/[id]/route");
    expect((await GET(new Request("http://x"), { params: Promise.resolve({ id: newId() }) })).status).toBe(404);
  });

  it("pays the verified wallet, never the one in the body, and refuses without one", async () => {
    const { request } = (await (await create("did:privy:bind")).json()) as { request: { wallet: string; url: string } };
    expect(request.wallet).toBe(wallet);
    expect(request.url).not.toContain(other);
    expect((await create("did:privy:bind", null)).status).toBe(403);
  });

  it("shows only public fields on the pay link", async () => {
    const res = await create("did:privy:public");
    const { request } = (await res.json()) as { request: { id: string } };
    const { GET } = await import("@/app/api/pay/[id]/route");
    rpc.mockResolvedValue([]);
    const pub = await (await GET(new Request("http://x"), { params: Promise.resolve({ id: request.id }) })).json();
    expect(Object.keys(pub).sort()).toEqual(["cents", "description", "id", "name", "paid", "url"]);
    expect(JSON.stringify(pub)).not.toContain("did:privy");
  });

  it("limits link creation to 10 an hour per user and checks the amount", async () => {
    for (let i = 0; i < 10; i++) expect((await create()).status).toBe(200);
    expect((await create()).status).toBe(429);
    const { POST } = await import("@/app/api/payday/route");
    const tooBig = JSON.stringify({ amount: "9999", description: "x", name: "Ada", wallet });
    expect((await POST(new Request("http://x", { method: "POST", headers: { authorization: "Bearer did:privy:big" }, body: tooBig }))).status).toBe(400);
  });
});

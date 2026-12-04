import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fonbnkConfig, fonbnkUrl, signJwt } from "@/lib/onramp/fonbnk";

const ADDRESS = "So11111111111111111111111111111111111111112";
const sandbox = { mode: "sandbox" as const, source: "src123", secret: "shh" };

describe("fonbnkConfig", () => {
  it("is off by default, and off when a credential is missing", () => {
    expect(fonbnkConfig({})).toEqual({ mode: "off" });
    expect(fonbnkConfig({ FONBNK_MODE: "sandbox", FONBNK_SOURCE: "s" })).toEqual({ mode: "off" });
    expect(fonbnkConfig({ FONBNK_MODE: "off", FONBNK_SOURCE: "s", FONBNK_SIGNATURE_SECRET: "k" })).toEqual({ mode: "off" });
  });
  it("is on with a mode and both credentials", () => {
    expect(fonbnkConfig({ FONBNK_MODE: "live", FONBNK_SOURCE: "s", FONBNK_SIGNATURE_SECRET: "k" })).toEqual({ mode: "live", source: "s", secret: "k" });
  });
});

describe("signJwt", () => {
  it("makes an HS256 JWT that verifies with the secret", () => {
    const [h, p, sig] = signJwt({ uid: "u1", exp: 10 }, "shh").split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({ uid: "u1", exp: 10 });
    expect(sig).toBe(createHmac("sha256", "shh").update(`${h}.${p}`).digest("base64url"));
  });
});

describe("fonbnkUrl", () => {
  it("prefills Nigeria bank transfer, naira amount and USDC on Solana to the locked address", () => {
    const url = new URL(fonbnkUrl(sandbox, ADDRESS, 20000, 1000));
    expect(url.origin).toBe("https://sandbox-pay.fonbnk.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      source: "src123",
      network: "SOLANA",
      asset: "USDC",
      address: ADDRESS,
      freezeWallet: "true",
      countryIsoCode: "NG",
      currencyIsoCode: "NGN",
      paymentChannel: "bank",
      amount: "20000",
      currency: "local",
    });
    const payload = JSON.parse(Buffer.from(url.searchParams.get("signature")!.split(".")[1], "base64url").toString());
    expect(payload.exp - payload.iat).toBe(900);
    expect(url.toString()).not.toContain("shh");
  });
  it("uses the live widget in live mode and leaves the amount to the user when none is given", () => {
    const url = new URL(fonbnkUrl({ ...sandbox, mode: "live" }, ADDRESS, null));
    expect(url.origin).toBe("https://pay.fonbnk.com");
    expect(url.searchParams.has("amount")).toBe(false);
  });
});

describe("GET /api/onramp/fonbnk", () => {
  const call = async (env: Record<string, string>, query = "") => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    try {
      const { GET } = await import("@/app/api/onramp/fonbnk/route");
      return await GET(new Request(`http://localhost/api/onramp/fonbnk${query}`));
    } finally {
      process.env = saved;
    }
  };
  const on = { FONBNK_MODE: "sandbox", FONBNK_SOURCE: "src123", FONBNK_SIGNATURE_SECRET: "shh" };

  it("reports the mode, and off when not configured", async () => {
    expect(await (await call({ FONBNK_MODE: "off" })).json()).toEqual({ mode: "off" });
    expect(await (await call(on)).json()).toEqual({ mode: "sandbox" });
  });
  it("redirects to a signed sandbox link, and refuses bad input or when off", async () => {
    const res = await call(on, `?address=${ADDRESS}&amount=20000`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toMatch(/^https:\/\/sandbox-pay\.fonbnk\.com\/\?source=src123&signature=/);
    expect((await call(on, "?address=nope")).status).toBe(400);
    expect((await call(on, `?address=${ADDRESS}&amount=1.5`)).status).toBe(400);
    expect((await call({ FONBNK_MODE: "off" }, `?address=${ADDRESS}`)).status).toBe(404);
  });
});

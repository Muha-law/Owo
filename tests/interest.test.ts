import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { pickIdentityToken } from "@/lib/auth/identityToken";
import { walletOf } from "@/lib/auth/requestUser";
import { resetPrivyKeys, verifyPrivyToken, verifyPrivyWallet } from "@/lib/auth/privyToken";

const APP = "test-app-id";
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o: object) => b64url(new TextEncoder().encode(JSON.stringify(o)));

let keys: CryptoKeyPair;
let publicJwk: JsonWebKey;
beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  publicJwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
});

async function token(claims: Record<string, unknown>, signWith = keys.privateKey) {
  const head = enc({ alg: "ES256", typ: "JWT", kid: "k1" });
  const body = enc({ iss: "privy.io", aud: APP, sub: "did:privy:alice", exp: Math.floor(Date.now() / 1000) + 600, ...claims });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signWith, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

function serveJwks() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (String(url) === `https://auth.privy.io/api/v1/apps/${APP}/jwks.json`) return Response.json({ keys: [{ ...publicJwk, kid: "k1", alg: "ES256" }] });
    throw new Error(`unexpected fetch ${String(url)}`);
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetPrivyKeys();
});

describe("verifyPrivyToken", () => {
  it("returns the Privy user id for a valid token signed by the app's key", async () => {
    serveJwks();
    expect(await verifyPrivyToken(await token({}), APP)).toBe("did:privy:alice");
  });

  it("rejects other apps, other issuers, expired and forged tokens", async () => {
    serveJwks();
    expect(await verifyPrivyToken(await token({ aud: "other-app" }), APP)).toBeNull();
    expect(await verifyPrivyToken(await token({ iss: "evil.example" }), APP)).toBeNull();
    expect(await verifyPrivyToken(await token({ exp: Math.floor(Date.now() / 1000) - 5 }), APP)).toBeNull();
    const other = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    expect(await verifyPrivyToken(await token({}, other.privateKey), APP)).toBeNull();
    const valid = await token({});
    const [h, , s] = valid.split(".");
    expect(await verifyPrivyToken(`${h}.${enc({ iss: "privy.io", aud: APP, sub: "did:privy:mallory", exp: 9e9 })}.${s}`, APP)).toBeNull();
    expect(await verifyPrivyToken("not-a-jwt", APP)).toBeNull();
  });
});

describe("verifyPrivyWallet", () => {
  const sol = (address: string, client: string) => ({ type: "wallet", chain_type: "solana", wallet_client_type: client, address });
  const linked = (...accounts: object[]) => ({ linked_accounts: JSON.stringify([{ type: "email", address: "a@example.com" }, { ...sol("0xeth", "privy"), chain_type: "ethereum" }, ...accounts]) });

  it("picks the user's embedded Solana wallet, else their first Solana wallet", async () => {
    serveJwks();
    const alice = "did:privy:alice";
    expect(await verifyPrivyWallet(await token(linked(sol("External", "phantom"), sol("Embedded", "privy"))), APP, alice)).toBe("Embedded");
    expect(await verifyPrivyWallet(await token(linked(sol("External", "phantom"))), APP, alice)).toBe("External");
  });

  it("reads the token from the header, else from Privy's cookie, for the logged-in user only", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRIVY_APP_ID", APP);
    serveJwks();
    const good = await token(linked(sol("Embedded", "privy")));
    const from = (headers: Record<string, string>, user = "did:privy:alice") => walletOf(new Request("http://x", { headers }), user);
    expect(await from({ "privy-id-token": good })).toBe("Embedded");
    expect(await from({ cookie: `privy-session=t; privy-id-token=${good}; other=1` })).toBe("Embedded");
    expect(await from({ "privy-id-token": "stale", cookie: `privy-id-token=${good}` })).toBe("Embedded");
    expect(await from({ cookie: `privy-id-token=${good}` }, "did:privy:bob")).toBeNull();
    expect(await from({})).toBeNull();
  });

  it("sends the token Privy already holds without calling Privy, and keeps it if a new one is refused (429)", async () => {
    const limited = vi.fn(async () => Promise.reject(new Error("429")));
    expect(await pickIdentityToken("held", limited)).toBe("held");
    expect(limited).not.toHaveBeenCalled();
    expect(await pickIdentityToken("held", limited, true)).toBe("held");
    expect(await pickIdentityToken("held", async () => "new", true)).toBe("new");
    expect(await pickIdentityToken(null, async () => "new")).toBe("new");
  });

  it("refuses another user's token, a forged one, an access token and one without a Solana wallet", async () => {
    serveJwks();
    const good = linked(sol("Embedded", "privy"));
    const other = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    expect(await verifyPrivyWallet(await token(good), APP, "did:privy:bob")).toBeNull();
    expect(await verifyPrivyWallet(await token(good, other.privateKey), APP, "did:privy:alice")).toBeNull();
    expect(await verifyPrivyWallet(await token({}), APP, "did:privy:alice")).toBeNull();
    expect(await verifyPrivyWallet(await token(linked()), APP, "did:privy:alice")).toBeNull();
  });
});

describe("/api/interest and /api/admin/interest (in-memory store outside production)", () => {
  it("stores interest per verified user, rejects anonymous calls and unknown assets, and counts", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRIVY_APP_ID", APP);
    serveJwks();
    const { GET, POST } = await import("@/app/api/interest/route");
    const admin = await import("@/app/api/admin/interest/route");
    const req = (method: string, auth?: string, body?: object) =>
      new Request("http://localhost/api/interest", {
        method,
        headers: auth ? { authorization: `Bearer ${auth}` } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    const alice = await token({});
    const bob = await token({ sub: "did:privy:bob" });

    expect((await POST(req("POST", undefined, { asset: "bua-foods" }))).status).toBe(401);
    expect((await POST(req("POST", "forged.token.here", { asset: "bua-foods" }))).status).toBe(401);
    expect((await POST(req("POST", alice, { asset: "apple" }))).status).toBe(400); // only upcoming NGX stocks
    expect((await POST(req("POST", alice, { asset: "bua-foods" }))).status).toBe(204);
    expect((await POST(req("POST", alice, { asset: "bua-foods" }))).status).toBe(204); // twice = still one person
    expect((await POST(req("POST", bob, { asset: "bua-foods" }))).status).toBe(204);
    expect((await POST(req("POST", bob, { asset: "seplat-energy" }))).status).toBe(204);

    expect(await (await GET(req("GET", alice))).json()).toEqual({ assets: ["bua-foods"] });
    const counts = await (await admin.GET(new Request("http://localhost/api/admin/interest"))).json();
    expect(counts).toEqual({ counts: { "dangote-refinery": 0, "seplat-energy": 1, "bua-foods": 2 } });
  }, 30_000); // first import of two route modules is slow when every test file runs in parallel

  it("hides the admin route in production without the admin token", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_TOKEN", "s3cret-admin-token");
    const admin = await import("@/app/api/admin/interest/route");
    expect((await admin.GET(new Request("http://localhost/api/admin/interest"))).status).toBe(404);
    expect((await admin.GET(new Request("http://localhost/api/admin/interest", { headers: { authorization: "Bearer wrong" } }))).status).toBe(404);
  });
});

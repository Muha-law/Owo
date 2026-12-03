/**
 * Verifies a Privy access token (ES256 JWT) on the server with Web Crypto, against the app's public keys from
 * Privy's JWKS (auth.privy.io/api/v1/apps/<app id>/jwks.json, checked live). Claims per
 * docs.privy.io/authentication/user-authentication/access-tokens: iss "privy.io", aud = app id, sub = Privy user DID.
 */
const JWKS_TTL_MS = 60 * 60_000;
let jwks: { at: number; appId: string; keys: Promise<JsonWebKey[]> } | null = null;

function loadKeys(appId: string): Promise<JsonWebKey[]> {
  if (jwks && jwks.appId === appId && Date.now() - jwks.at < JWKS_TTL_MS) return jwks.keys;
  const keys = fetch(`https://auth.privy.io/api/v1/apps/${encodeURIComponent(appId)}/jwks.json`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Privy JWKS HTTP ${r.status}`))))
    .then((j: { keys?: (JsonWebKey & { kid?: string })[] }) => j.keys ?? []);
  jwks = { at: Date.now(), appId, keys };
  keys.catch(() => (jwks = null)); // don't cache a failure
  return keys;
}

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

/** The Privy user id (DID) if the token is valid for this app, else null. */
export async function verifyPrivyToken(token: string, appId: string, now = Date.now()): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = json(parts[0]) as { alg?: string; kid?: string };
    if (header.alg !== "ES256") return null;
    const claims = json(parts[1]) as { iss?: string; aud?: string | string[]; sub?: string; exp?: number; nbf?: number };
    const keys = (await loadKeys(appId)) as (JsonWebKey & { kid?: string })[];
    const jwk = keys.find((k) => !header.kid || k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const seconds = now / 1000;
    if (!ok || claims.iss !== "privy.io" || !aud.includes(appId) || !claims.sub) return null;
    if (typeof claims.exp !== "number" || claims.exp < seconds || (claims.nbf && claims.nbf > seconds + 60)) return null;
    return claims.sub;
  } catch {
    return null;
  }
}

/** Test hook: forget cached keys. */
export const resetPrivyKeys = () => (jwks = null);

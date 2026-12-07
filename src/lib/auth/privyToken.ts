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

interface Claims {
  iss?: string;
  aud?: string | string[];
  sub: string;
  exp?: number;
  nbf?: number;
  /** Identity tokens only: the user's linked accounts, as a JSON string. */
  linked_accounts?: unknown;
}

/** The claims of a Privy access or identity token (same key and checks for both) if it's valid for this app, else null. */
async function verifyClaims(token: string, appId: string, now: number): Promise<Claims | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = json(parts[0]) as { alg?: string; kid?: string };
    if (header.alg !== "ES256") return null;
    const claims = json(parts[1]) as Claims;
    const keys = (await loadKeys(appId)) as (JsonWebKey & { kid?: string })[];
    const jwk = keys.find((k) => !header.kid || k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const seconds = now / 1000;
    if (!ok || claims.iss !== "privy.io" || !aud.includes(appId) || !claims.sub) return null;
    if (typeof claims.exp !== "number" || claims.exp < seconds || (claims.nbf && claims.nbf > seconds + 60)) return null;
    return claims;
  } catch {
    return null;
  }
}

/** The Privy user id (DID) if the token is valid for this app, else null. */
export const verifyPrivyToken = async (token: string, appId: string, now = Date.now()): Promise<string | null> => (await verifyClaims(token, appId, now))?.sub ?? null;

/**
 * The Solana wallet Privy says belongs to `user`, from their signed identity token (docs.privy.io/user-management/users/
 * identity-tokens; field names from @privy-io/node's parser). Same pick as the app: embedded first, else the first linked.
 */
export async function verifyPrivyWallet(idToken: string, appId: string, user: string, now = Date.now()): Promise<string | null> {
  const claims = await verifyClaims(idToken, appId, now);
  if (claims?.sub !== user || typeof claims.linked_accounts !== "string") return null;
  try {
    const accounts = JSON.parse(claims.linked_accounts) as { type?: string; chain_type?: string; wallet_client_type?: string; address?: string }[];
    const wallets = accounts.filter((a) => a.type === "wallet" && a.chain_type === "solana");
    return (wallets.find((w) => w.wallet_client_type === "privy") ?? wallets[0])?.address ?? null;
  } catch {
    return null;
  }
}

/** Test hook: forget cached keys. */
export const resetPrivyKeys = () => (jwks = null);

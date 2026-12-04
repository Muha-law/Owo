import { createHmac, randomUUID } from "node:crypto";
import { readEnv } from "@/lib/config/env";

// Fonbnk Pay widget (docs.fonbnk.com/widget-integration): naira bank transfer in, USDC on Solana out to the user's
// own wallet. The link is signed with an HS256 JWT from the merchant's URL signature secret (server only).

export type FonbnkMode = "off" | "sandbox" | "live";
type EnvSource = Record<string, string | undefined>;

const WIDGET = { sandbox: "https://sandbox-pay.fonbnk.com", live: "https://pay.fonbnk.com" } as const;
const LINK_TTL_S = 15 * 60; // per checkout; Fonbnk suggests "minutes to an hour"

export type FonbnkConfig = { mode: "off" } | { mode: "sandbox" | "live"; source: string; secret: string };

/** Off unless FONBNK_MODE is sandbox or live and both credentials are set. */
export function fonbnkConfig(source: EnvSource = process.env): FonbnkConfig {
  const env = readEnv(source);
  if (env.FONBNK_MODE === "off" || !env.FONBNK_SOURCE || !env.FONBNK_SIGNATURE_SECRET) return { mode: "off" };
  return { mode: env.FONBNK_MODE, source: env.FONBNK_SOURCE, secret: env.FONBNK_SIGNATURE_SECRET };
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

/** HS256 JWT, as Fonbnk's `jsonwebtoken.sign({ uid }, secret, { algorithm: "HS256", expiresIn })`. */
export function signJwt(payload: Record<string, unknown>, secret: string): string {
  const body = `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify(payload))}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

/** Signed widget URL: Nigeria, bank transfer, `amountNgn` naira, USDC on Solana to `address` (locked). */
export function fonbnkUrl(config: Exclude<FonbnkConfig, { mode: "off" }>, address: string, amountNgn: number | null, nowS = Math.floor(Date.now() / 1000)): string {
  const url = new URL(WIDGET[config.mode]);
  const params: Record<string, string> = {
    source: config.source,
    signature: signJwt({ uid: randomUUID(), iat: nowS, exp: nowS + LINK_TTL_S }, config.secret),
    network: "SOLANA",
    asset: "USDC",
    address,
    freezeWallet: "true",
    countryIsoCode: "NG",
    currencyIsoCode: "NGN",
    paymentChannel: "bank",
  };
  if (amountNgn !== null) Object.assign(params, { amount: String(amountNgn), currency: "local" });
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

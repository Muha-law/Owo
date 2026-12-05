import { z } from "zod";

const EnvSchema = z.object({
  // Empty string counts as missing, so `COINGECKO_API_KEY=` in .env.local behaves like no key.
  COINGECKO_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  COINGECKO_PLAN: z.enum(["pro", "demo"]).default("pro"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  /** Server only: the URL carries the RPC provider's key. */
  SOLANA_RPC_URL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.url().optional()),
  /** Optional, server only. Without it Jupiter allows 0.5 requests a second per server. */
  JUPITER_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  /** Server only. Upstash Redis REST for "Notify me" and alerts. Vercel's integration sets KV_REST_API_*; UPSTASH_* is the fallback. */
  UPSTASH_REDIS_REST_URL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  UPSTASH_REDIS_REST_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  KV_REST_API_URL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  KV_REST_API_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  /** Web push (alerts). The public VAPID key is public by design; the private key and CRON_SECRET are server only. */
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  VAPID_PRIVATE_KEY: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  /** Vercel sends it as `Authorization: Bearer <CRON_SECRET>` on scheduled runs. */
  CRON_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  /** Fonbnk naira on-ramp: off (default), sandbox (no real money) or live (after KYB). */
  FONBNK_MODE: z.enum(["off", "sandbox", "live"]).default("off"),
  /** Server only. Fonbnk merchant "Source" and URL signature secret, from the dashboard of the mode in use. */
  FONBNK_SOURCE: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  FONBNK_SIGNATURE_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  /** Server only. Bearer token for /api/admin/* in production (unset: those routes are 404 in production). */
  ADMIN_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
});

export type Env = z.infer<typeof EnvSchema>;
type EnvSource = Record<string, string | undefined>;
export type CoinGeckoPlan = Env["COINGECKO_PLAN"];

export interface CoinGeckoConfig {
  plan: CoinGeckoPlan;
  baseUrl: string;
  headerName: string;
  apiKey: string;
}

/** Thrown when server config is missing or invalid. Routes map it to 503. Never carries secret values. */
export class ConfigError extends Error {
  readonly name = "ConfigError";
}

const PLANS: Record<CoinGeckoPlan, { baseUrl: string; headerName: string }> = {
  pro: { baseUrl: "https://pro-api.coingecko.com/api/v3", headerName: "x-cg-pro-api-key" },
  demo: { baseUrl: "https://api.coingecko.com/api/v3", headerName: "x-cg-demo-api-key" },
};

/** Parsed lazily so the app (and /api/health) starts without a key. */
export function readEnv(source: EnvSource = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    // Only field names, never values.
    const fields = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new ConfigError(`Invalid environment config: ${fields}`);
  }
  return result.data;
}

export function coinGeckoConfig(source: EnvSource = process.env): CoinGeckoConfig {
  const env = readEnv(source);
  if (!env.COINGECKO_API_KEY) {
    throw new ConfigError("COINGECKO_API_KEY is not set. Add it to .env.local (see .env.example).");
  }
  return { plan: env.COINGECKO_PLAN, apiKey: env.COINGECKO_API_KEY, ...PLANS[env.COINGECKO_PLAN] };
}

/** Solana RPC endpoint (mainnet). Never sent to the browser or logged. */
export function solanaRpcUrl(source: EnvSource = process.env): string {
  const url = readEnv(source).SOLANA_RPC_URL;
  if (!url) throw new ConfigError("SOLANA_RPC_URL is not set. Add it to .env.local (see .env.example).");
  return url;
}

export const jupiterApiKey = (source: EnvSource = process.env) => readEnv(source).JUPITER_API_KEY;

/**
 * Upstash Redis REST credentials, or null when not configured. Vercel's Upstash integration sets KV_REST_API_URL and
 * KV_REST_API_TOKEN (read-write); UPSTASH_REDIS_REST_* are the fallback. Each pair is taken whole, never mixed.
 */
export function redisConfig(source: EnvSource = process.env): { url: string; token: string } | null {
  const env = readEnv(source);
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) return { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) return { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  return null;
}

export const adminToken = (source: EnvSource = process.env) => readEnv(source).ADMIN_TOKEN;

/** VAPID keys for web push, or null when alerts aren't set up. */
export function pushConfig(source: EnvSource = process.env): { publicKey: string; privateKey: string } | null {
  const env = readEnv(source);
  return env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? { publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY } : null;
}

export const cronSecret = (source: EnvSource = process.env) => readEnv(source).CRON_SECRET;

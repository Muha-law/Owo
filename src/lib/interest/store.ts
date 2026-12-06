import { ConfigError, redisConfig } from "@/lib/config/env";

/**
 * "Notify me" interest: one Redis set per upcoming asset holding Privy user ids. Upstash Redis over REST (no SDK),
 * because Vercel's file system doesn't persist between requests. In development without Redis, an in-memory store
 * (lost on restart) so the flow can be tried; production without Redis is a config error.
 */
const memory = new Map<string, Set<string>>();
const key = (assetId: string) => `interest:${assetId}`;

export async function redis<T>(command: (string | number)[]): Promise<T> {
  const config = redisConfig();
  if (!config) throw new ConfigError("Redis is not configured (UPSTASH_REDIS_REST_URL / _TOKEN).");
  const res = await fetch(config.url, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(5_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
  if (!res.ok || !body || body.error) throw new Error(`Redis ${String(command[0])} failed: HTTP ${res.status}`);
  return body.result as T;
}

/** Development without Redis: callers keep data in memory instead. */
export const inMemory = () => !redisConfig() && process.env.NODE_ENV !== "production";

/** True if this user wasn't on the list yet. */
export async function addInterest(assetId: string, userId: string): Promise<boolean> {
  if (inMemory()) {
    const had = memory.get(key(assetId))?.has(userId) ?? false;
    memory.set(key(assetId), (memory.get(key(assetId)) ?? new Set()).add(userId));
    return !had;
  }
  return (await redis<number>(["SADD", key(assetId), userId])) === 1;
}

export async function interestOf(userId: string, assetIds: readonly string[]): Promise<string[]> {
  if (inMemory()) return assetIds.filter((id) => memory.get(key(id))?.has(userId));
  const hits = await Promise.all(assetIds.map((id) => redis<number>(["SISMEMBER", key(id), userId])));
  return assetIds.filter((_, i) => hits[i] === 1);
}

export async function interestCounts(assetIds: readonly string[]): Promise<Record<string, number>> {
  if (inMemory()) return Object.fromEntries(assetIds.map((id) => [id, memory.get(key(id))?.size ?? 0]));
  const counts = await Promise.all(assetIds.map((id) => redis<number>(["SCARD", key(id)])));
  return Object.fromEntries(assetIds.map((id, i) => [id, counts[i]]));
}

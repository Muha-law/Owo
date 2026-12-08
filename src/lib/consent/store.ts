import { inMemory, redis } from "@/lib/interest/store";
import { TERMS_VERSION } from "@/lib/legal";

/** "I understand the risks", in Upstash: `consent` (Privy user id → { version, at }), the latest acceptance only. */
const mem = new Map<string, string>();

export async function accept(user: string): Promise<void> {
  const value = JSON.stringify({ version: TERMS_VERSION, at: Date.now() });
  if (inMemory()) mem.set(user, value);
  else await redis(["HSET", "consent", user, value]);
}

/** True if this user accepted the current version. */
export async function hasAccepted(user: string): Promise<boolean> {
  const v = inMemory() ? mem.get(user) : await redis<string | null>(["HGET", "consent", user]);
  return !!v && (JSON.parse(v) as { version: string }).version === TERMS_VERSION;
}

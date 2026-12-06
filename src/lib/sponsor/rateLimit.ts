import { inMemory, redis } from "@/lib/interest/store";

export const SPONSORED_PER_HOUR = 30;
const HOUR_MS = 3_600_000;
const memory = new Map<string, number>();

/** Takes one of a wallet's 30 sponsored sends this clock hour (Upstash; in memory in development without Redis). */
export async function takeSponsorSlot(wallet: string, now = Date.now()): Promise<boolean> {
  const key = `sponsor:rl:${wallet}:${Math.floor(now / HOUR_MS)}`;
  if (inMemory()) {
    const n = (memory.get(key) ?? 0) + 1;
    memory.set(key, n);
    return n <= SPONSORED_PER_HOUR;
  }
  const n = await redis<number>(["INCR", key]);
  if (n === 1) await redis(["EXPIRE", key, HOUR_MS / 1000]);
  return n <= SPONSORED_PER_HOUR;
}

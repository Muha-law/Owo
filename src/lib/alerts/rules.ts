import { z } from "zod";

/** Price alerts per user, so one account can't fill the store. */
export const MAX_ALERTS_PER_USER = 20;

const threshold = z.number().finite().positive().max(1e9);

/** What a user can ask for (validated at the API; the server adds id, user, baseline and createdAt). */
export const NewAlert = z.discriminatedUnion("type", [
  z.object({ type: z.literal("price"), assetId: z.string().regex(/^[a-z0-9-]{1,60}$/), direction: z.enum(["above", "below"]), value: threshold }),
  z.object({ type: z.literal("fx"), direction: z.enum(["above", "below"]), value: threshold }),
  // Earn's rate moves by at least `value` percentage points (up or down) from the rate when the alert was set.
  z.object({ type: z.literal("apr"), value: z.number().finite().min(0.1).max(50) }),
]);
export type NewAlert = z.infer<typeof NewAlert>;

export type Alert = NewAlert & { id: string; user: string; createdAt: number; baseline?: number; assetName?: string };

export interface Market {
  /** USD price by asset id. */
  prices: Record<string, number>;
  /** Naira per dollar (CoinGecko's USDC price in NGN). */
  ngnPerUsd: number | null;
  /** Jupiter Lend USDC APR, %. */
  apr: number | null;
}

const crossed = (direction: "above" | "below", now: number, value: number) => (direction === "above" ? now >= value : now <= value);
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 })}`;
const ngn = (n: number) => `₦${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** The notification for an alert whose condition holds now, else null (missing data never fires). */
export function alertMessage(a: Alert, m: Market): { title: string; body: string; url: string } | null {
  if (a.type === "price") {
    const p = m.prices[a.assetId];
    if (p === undefined || !crossed(a.direction, p, a.value)) return null;
    const name = a.assetName ?? a.assetId;
    return { title: `${name} is ${a.direction} ${usd(a.value)}`, body: `${name} is at ${usd(p)} now (CoinGecko).`, url: `/asset/${a.assetId}` };
  }
  if (a.type === "fx") {
    if (m.ngnPerUsd === null || !crossed(a.direction, m.ngnPerUsd, a.value)) return null;
    return { title: `$1 is ${a.direction} ${ngn(a.value)}`, body: `$1 is ${ngn(m.ngnPerUsd)} now (CoinGecko's USDC price in naira).`, url: "/" };
  }
  if (m.apr === null || a.baseline === undefined || Math.abs(m.apr - a.baseline) < a.value) return null;
  return { title: `Earn rate ${m.apr > a.baseline ? "up" : "down"} to ${m.apr.toFixed(2)}%`, body: `It was ${a.baseline.toFixed(2)}% a year when you set this alert (Jupiter Lend).`, url: "/" };
}

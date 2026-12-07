import { z } from "zod";
import { TRADE_LIMITS } from "@/lib/trade/config";

/** Where a share of a payment goes: "cash" (stays as dollars), "earn" (Jupiter Lend) or a listed asset's id. */
export const CASH = "cash";
export const EARN = "earn";
export const MAX_LEGS = 6;

export const SplitRule = z
  .array(z.object({ to: z.string().min(1).max(100), pct: z.int().min(1).max(100) }))
  .min(1)
  .max(MAX_LEGS)
  .refine((r) => new Set(r.map((l) => l.to)).size === r.length, "Each choice can only be used once")
  .refine((r) => r.reduce((s, l) => s + l.pct, 0) === 100, "The split must add up to 100%");
export type SplitRule = z.infer<typeof SplitRule>;

/** A leg's state. Once claimed ("started") it runs at most once; a leg that was signed is never run again. */
export interface LegRecord {
  status: "started" | "success" | "failed" | "pending";
  signature: string | null;
  at: number;
}
/** What was applied to one payment: the rule as it was then, and each leg by destination. */
export interface SplitRecord {
  rule: SplitRule;
  legs: Record<string, LegRecord>;
}

export interface PlannedLeg {
  to: string;
  pct: number;
  /** USDC base units to move. */
  raw: string;
  /** Under the buy minimum: not run, stays as dollars. */
  skipped: boolean;
  /** Over the beta maximum per buy: cut to it, the rest stays as dollars. */
  capped: boolean;
}

/** The legs of a payment that move money (everything except "cash"), rounded down: the remainder stays as dollars. */
export function planSplit(paidUsd: number, rule: SplitRule): PlannedLeg[] {
  const total = BigInt(Math.round(paidUsd * 1e6));
  const max = BigInt(TRADE_LIMITS.maxUsd * 1e6);
  return rule
    .filter((l) => l.to !== CASH)
    .map(({ to, pct }) => {
      const share = (total * BigInt(pct)) / BigInt(100);
      const capped = to !== EARN && share > max;
      return { to, pct, raw: (capped ? max : share).toString(), skipped: share < BigInt(TRADE_LIMITS.minUsd * 1e6), capped };
    });
}

export type ActivityEntry<T> = { time: number | null; item: T; split?: undefined } | { time: number | null; split: { id: string; usd: number; items: T[] }; item?: undefined };

/** Activity with each payment's split legs gathered into one entry, at its newest leg's place (items are newest first). */
export function groupSplits<T extends { signature: string; time: number | null }>(
  items: T[],
  requests: { id: string; paid?: { usd: number }; split?: SplitRecord | null }[]
): ActivityEntry<T>[] {
  const bySignature = new Map(requests.flatMap((r) => Object.values(r.split?.legs ?? {}).flatMap((l) => (l.signature ? [[l.signature, r] as const] : []))));
  const groups = new Map<string, T[]>();
  const out: ActivityEntry<T>[] = [];
  for (const item of items) {
    const r = bySignature.get(item.signature);
    if (!r?.paid) {
      out.push({ time: item.time, item });
      continue;
    }
    const open = groups.get(r.id);
    if (open) open.push(item);
    else {
      const legs = [item];
      groups.set(r.id, legs);
      out.push({ time: item.time, split: { id: r.id, usd: r.paid.usd, items: legs } });
    }
  }
  return out;
}

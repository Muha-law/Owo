import { inMemory, redis } from "@/lib/interest/store";

/** Feature toggles, in Upstash (hash `flags`), read at request time: flipping one needs no redeploy. */
export const FLAG_DEFAULTS = { payday_enabled: false } as const;
export type Flag = keyof typeof FLAG_DEFAULTS;
export const isFlag = (v: unknown): v is Flag => typeof v === "string" && Object.hasOwn(FLAG_DEFAULTS, v);

const mem = new Map<Flag, boolean>();

export async function readFlags(): Promise<Record<Flag, boolean>> {
  const out = { ...FLAG_DEFAULTS } as Record<Flag, boolean>;
  if (inMemory()) {
    for (const [k, v] of mem) out[k] = v;
    return out;
  }
  // Redis down: every flag reads as its default (off), never on by accident.
  const flat = await redis<string[]>(["HGETALL", "flags"]).catch(() => [] as string[]);
  for (let i = 0; i + 1 < flat.length; i += 2) if (isFlag(flat[i])) out[flat[i] as Flag] = flat[i + 1] === "on";
  return out;
}

export async function setFlag(flag: Flag, on: boolean): Promise<void> {
  if (inMemory()) mem.set(flag, on);
  else await redis(["HSET", "flags", flag, on ? "on" : "off"]);
}

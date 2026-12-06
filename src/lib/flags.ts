import { inMemory, redis } from "@/lib/interest/store";

/**
 * Feature toggles, in Upstash, read at request time: flipping one needs no redeploy. Previews and local dev share the
 * production Upstash, so only production uses `flags`; everything else uses `flags:preview`. Toggling a preview (or
 * local /admin) never changes production, and merging never switches a feature on there. Previews default Payday on.
 */
export const FLAG_DEFAULTS = { payday_enabled: false } as const;
const PREVIEW_DEFAULTS: Record<Flag, boolean> = { payday_enabled: true };
export type Flag = keyof typeof FLAG_DEFAULTS;
export const isFlag = (v: unknown): v is Flag => typeof v === "string" && Object.hasOwn(FLAG_DEFAULTS, v);

const preview = () => process.env.VERCEL_ENV === "preview";
const KEY = () => (process.env.VERCEL_ENV === "production" ? "flags" : "flags:preview");
const mem = new Map<Flag, boolean>();

export async function readFlags(): Promise<Record<Flag, boolean>> {
  const out = { ...(preview() ? PREVIEW_DEFAULTS : FLAG_DEFAULTS) } as Record<Flag, boolean>;
  if (inMemory()) {
    for (const [k, v] of mem) out[k] = v;
    return out;
  }
  // Redis down: every flag reads as its default (off in production), never on by accident.
  const flat = await redis<string[]>(["HGETALL", KEY()]).catch(() => [] as string[]);
  for (let i = 0; i + 1 < flat.length; i += 2) if (isFlag(flat[i])) out[flat[i] as Flag] = flat[i + 1] === "on";
  return out;
}

export async function setFlag(flag: Flag, on: boolean): Promise<void> {
  if (inMemory()) mem.set(flag, on);
  else await redis(["HSET", KEY(), flag, on ? "on" : "off"]);
}

export const flagOn = async (flag: Flag) => (await readFlags())[flag];

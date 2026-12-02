// shortcut: per-process in-memory cache, not shared across serverless instances; move to a shared store (e.g. Redis) if we scale out.

export const TTL = {
  price: 30_000,
  chart: 5 * 60_000,
  metadata: 60 * 60_000,
} as const;

interface Entry {
  value: unknown;
  expiresAt: number;
}

export class TtlCache {
  private entries = new Map<string, Entry>();

  constructor(private now: () => number = Date.now) {}

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set(key: string, value: unknown, ttlMs: number): void {
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
  }

  clear(): void {
    this.entries.clear();
  }
}

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until the window resets (for Retry-After). */
  retryAfterSeconds: number;
}

/**
 * Fixed-window counter per key (60 requests a minute by default).
 * shortcut: in memory and per server process, so limits reset on deploy and aren't shared across
 * instances; move to a shared store (e.g. Redis) when the app runs on more than one instance.
 */
export function createRateLimiter(limit = 60, windowMs = 60_000) {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return function check(key: string, now = Date.now()): RateLimitResult {
    let w = windows.get(key);
    if (!w || now >= w.resetAt) {
      if (windows.size > 10_000) for (const [k, old] of windows) if (now >= old.resetAt) windows.delete(k); // bound memory
      w = { count: 0, resetAt: now + windowMs };
      windows.set(key, w);
    }
    w.count++;
    return { ok: w.count <= limit, retryAfterSeconds: Math.ceil((w.resetAt - now) / 1000) };
  };
}

/** Client IP from the proxy headers (first hop of x-forwarded-for), else one shared bucket. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

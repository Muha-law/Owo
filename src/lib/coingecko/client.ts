import { coinGeckoConfig, type CoinGeckoConfig } from "@/lib/config/env";
import { TtlCache } from "./cache";
import type { CoinGeckoErrorBody } from "./types";

export type CoinGeckoErrorKind =
  | "auth" // 401/403: bad key, or the plan does not allow this request
  | "not_found"
  | "rate_limit"
  | "bad_request"
  | "upstream" // 5xx or network failure
  | "invalid_json"
  | "timeout";

export class CoinGeckoError extends Error {
  readonly name = "CoinGeckoError";
  constructor(
    readonly kind: CoinGeckoErrorKind,
    message: string,
    readonly status?: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface RequestOptions {
  ttlMs: number;
  /** Injection points for tests. */
  config?: CoinGeckoConfig;
  fetchImpl?: typeof fetch;
  cache?: TtlCache;
  timeoutMs?: number;
}

export type CallOptions = Omit<RequestOptions, "ttlMs">;

export const DEFAULT_TIMEOUT_MS = 8_000;
export const sharedCache = new TtlCache();

export async function cgGet<T>(path: string, params: QueryParams, opts: RequestOptions): Promise<T> {
  const config = opts.config ?? coinGeckoConfig();
  const url = buildUrl(config.baseUrl, path, params);
  const cache = opts.cache ?? sharedCache;
  const cacheKey = `${config.plan} ${url}`; // the key is sent as a header, so it is never in the URL

  const hit = cache.get<T>(cacheKey);
  if (hit !== undefined) return hit;

  const value = await request<T>(url, config, opts);
  cache.set(cacheKey, value, opts.ttlMs);
  return value;
}

export function buildUrl(baseUrl: string, path: string, params: QueryParams): string {
  const url = new URL(`${baseUrl}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function request<T>(url: string, config: CoinGeckoConfig, opts: RequestOptions): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = opts.fetchImpl ?? fetch;
  let res: Response;
  let body: string;
  try {
    res = await fetchImpl(url, {
      headers: { accept: "application/json", [config.headerName]: config.apiKey },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store", // our TtlCache is the only cache layer
    });
    body = await res.text();
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new CoinGeckoError("timeout", `CoinGecko did not respond within ${timeoutMs}ms`);
    }
    throw new CoinGeckoError("upstream", "Could not reach CoinGecko");
  }

  if (!res.ok) throw errorFromResponse(res, body, config.apiKey);
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new CoinGeckoError("invalid_json", "CoinGecko returned a response that is not valid JSON", res.status);
  }
}

function errorFromResponse(res: Response, body: string, apiKey: string): CoinGeckoError {
  const detail = upstreamMessage(body)?.replaceAll(apiKey, "[redacted]");
  const { status } = res;
  if (status === 429) {
    const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
    return new CoinGeckoError("rate_limit", "CoinGecko rate limit reached", status, retryAfter);
  }
  if (status === 401 || status === 403) {
    return new CoinGeckoError("auth", detail ?? "CoinGecko rejected the API key for this request", status);
  }
  if (status === 404) return new CoinGeckoError("not_found", detail ?? "Not found on CoinGecko", status);
  if (status >= 500) return new CoinGeckoError("upstream", `CoinGecko server error (${status})`, status);
  return new CoinGeckoError("bad_request", detail ?? `CoinGecko rejected the request (${status})`, status);
}

function upstreamMessage(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as CoinGeckoErrorBody;
    if (typeof parsed.error === "string") return parsed.error;
    return parsed.error?.status?.error_message?.trim() ?? parsed.status?.error_message?.trim();
  } catch {
    return undefined;
  }
}

/** retry-after is either delta-seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - now) / 1000));
}

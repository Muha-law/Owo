import { describe, expect, it } from "vitest";
import { ConfigError, coinGeckoConfig, readEnv } from "@/lib/config/env";

describe("env", () => {
  it("defaults plan to pro and app url to localhost", () => {
    const env = readEnv({});
    expect(env.COINGECKO_PLAN).toBe("pro");
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("starts without a key, but coinGeckoConfig throws a ConfigError", () => {
    expect(() => readEnv({})).not.toThrow();
    expect(() => coinGeckoConfig({})).toThrow(ConfigError);
  });

  it("treats an empty key as missing", () => {
    expect(() => coinGeckoConfig({ COINGECKO_API_KEY: "  " })).toThrow(/COINGECKO_API_KEY is not set/);
  });

  it("uses the pro base url and header by default", () => {
    expect(coinGeckoConfig({ COINGECKO_API_KEY: "k" })).toEqual({
      plan: "pro",
      apiKey: "k",
      baseUrl: "https://pro-api.coingecko.com/api/v3",
      headerName: "x-cg-pro-api-key",
    });
  });

  it("uses the demo base url and header for demo", () => {
    const c = coinGeckoConfig({ COINGECKO_API_KEY: "k", COINGECKO_PLAN: "demo" });
    expect(c.baseUrl).toBe("https://api.coingecko.com/api/v3");
    expect(c.headerName).toBe("x-cg-demo-api-key");
  });

  it("rejects an invalid plan without echoing any values", () => {
    try {
      coinGeckoConfig({ COINGECKO_API_KEY: "secret-key", COINGECKO_PLAN: "free" });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as Error).message).toContain("COINGECKO_PLAN");
      expect((err as Error).message).not.toContain("secret-key");
      expect((err as Error).message).not.toContain("free");
    }
  });
});

describe("redisConfig", () => {
  const KV = { KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "kv-token" };
  const UP = { UPSTASH_REDIS_REST_URL: "https://up.example", UPSTASH_REDIS_REST_TOKEN: "up-token" };
  it("reads Vercel's KV_REST_API_* first, then UPSTASH_*, and never mixes a pair", async () => {
    const { redisConfig } = await import("@/lib/config/env");
    expect(redisConfig({ ...KV, ...UP })).toEqual({ url: "https://kv.example", token: "kv-token" });
    expect(redisConfig(UP)).toEqual({ url: "https://up.example", token: "up-token" });
    expect(redisConfig({ KV_REST_API_URL: "https://kv.example", ...UP })).toEqual({ url: "https://up.example", token: "up-token" });
    expect(redisConfig({})).toBeNull();
  });
});

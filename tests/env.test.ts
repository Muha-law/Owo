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

import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as listAssets } from "@/app/api/assets/route";
import { GET as chart } from "@/app/api/assets/[id]/chart/route";
import { errorResponse } from "@/lib/api/respond";
import { UNAVAILABLE_MESSAGE } from "@/lib/api/messages";
import { CoinGeckoError } from "@/lib/coingecko/client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("API routes", () => {
  it("returns 503 config_error when the key is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("COINGECKO_API_KEY", "");
    const res = await listAssets(new Request("http://localhost/api/assets"));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("config_error");
  });

  it("sends only the generic message to clients and logs the detail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("COINGECKO_API_KEY", "");
    const body = await (await listAssets(new Request("http://localhost/api/assets"))).json();
    expect(body.error.message).toBe(UNAVAILABLE_MESSAGE);
    expect(JSON.stringify(body)).not.toMatch(/COINGECKO|env/i);
    expect(String(log.mock.calls[0])).toMatch(/COINGECKO_API_KEY is not set/);
  });

  it("returns 400 for an unknown kind", async () => {
    const res = await listAssets(new Request("http://localhost/api/assets?kind=crypto"));
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown asset and 400 for a bad range", async () => {
    expect((await chart(new Request("http://localhost/x?range=1D"), ctx("dogecoin"))).status).toBe(404);
    expect((await chart(new Request("http://localhost/x?range=5Y"), ctx("apple"))).status).toBe(400);
  });

  it("maps rate limits to 503 with retry-after, timeouts to 504", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const limited = errorResponse(new CoinGeckoError("rate_limit", "x", 429, 19));
    expect(limited.status).toBe(503);
    expect(limited.headers.get("retry-after")).toBe("19");
    expect(errorResponse(new CoinGeckoError("timeout", "x")).status).toBe(504);
    expect(errorResponse(new CoinGeckoError("upstream", "x", 500)).status).toBe(502);
  });
});

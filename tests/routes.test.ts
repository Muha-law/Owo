import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as listAssets } from "@/app/api/assets/route";
import { GET as chart } from "@/app/api/assets/[id]/chart/route";
import { errorResponse } from "@/lib/api/respond";
import { CoinGeckoError } from "@/lib/coingecko/client";

afterEach(() => vi.unstubAllEnvs());

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("API routes", () => {
  it("returns 503 config_error when the key is missing", async () => {
    vi.stubEnv("COINGECKO_API_KEY", "");
    const res = await listAssets(new Request("http://localhost/api/assets"));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("config_error");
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
    const limited = errorResponse(new CoinGeckoError("rate_limit", "x", 429, 19));
    expect(limited.status).toBe(503);
    expect(limited.headers.get("retry-after")).toBe("19");
    expect(errorResponse(new CoinGeckoError("timeout", "x")).status).toBe(504);
    expect(errorResponse(new CoinGeckoError("upstream", "x", 500)).status).toBe(502);
  });
});

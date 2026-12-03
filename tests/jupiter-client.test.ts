import { afterEach, describe, expect, it, vi } from "vitest";
import { executeOrder, getOrder } from "@/lib/jupiter/client";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Jupiter client", () => {
  it("sends JUPITER_API_KEY on both /order and /execute", async () => {
    vi.stubEnv("JUPITER_API_KEY", "test-jup-key");
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ status: "Failed", code: -1 }));
    await getOrder({ inputMint: "A", outputMint: "B", amount: "123457", slippageBps: 50, taker: "T" }).catch(() => {});
    await executeOrder("AAAA", "req-1").catch(() => {});
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, init] of fetch.mock.calls) expect((init?.headers as Record<string, string>)["x-api-key"]).toBe("test-jup-key");
  });
});

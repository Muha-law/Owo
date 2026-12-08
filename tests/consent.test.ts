import { afterEach, expect, it, vi } from "vitest";
import { analyticsUrl } from "@/lib/analyticsUrl";

vi.mock("@/lib/auth/requestUser", () => ({ userOf: async (r: Request) => r.headers.get("authorization") }));
const version = vi.hoisted(() => ({ TERMS_VERSION: "v1" }));
vi.mock("@/lib/legal", () => version);

afterEach(() => void (version.TERMS_VERSION = "v1"));

it("stores the risk acceptance per user, refuses anonymous calls, and asks again when the terms change", async () => {
  const { GET, POST } = await import("@/app/api/consent/route");
  const req = (method: string, user?: string) => new Request("http://x/api/consent", { method, headers: user ? { authorization: user } : {} });
  const accepted = async (user: string) => (await (await GET(req("GET", user))).json()).accepted;

  expect((await GET(req("GET"))).status).toBe(401);
  expect((await POST(req("POST"))).status).toBe(401);
  expect(await accepted("alice")).toBe(false);
  expect((await POST(req("POST", "alice"))).status).toBe(204);
  expect(await accepted("alice")).toBe(true);
  expect(await accepted("bob")).toBe(false);
  version.TERMS_VERSION = "v2";
  expect(await accepted("alice")).toBe(false);
});

it("keeps payment link ids and query strings out of analytics", () => {
  expect(analyticsUrl("https://x.app/pay/abc123?a=1")).toBe("https://x.app/pay/[id]");
  expect(analyticsUrl("https://x.app/payday/abc123")).toBe("https://x.app/payday/[id]");
  expect(analyticsUrl("https://x.app/payday")).toBe("https://x.app/payday");
  expect(analyticsUrl("https://x.app/?privy_oauth_code=secret#h")).toBe("https://x.app/");
});

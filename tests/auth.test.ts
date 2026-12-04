import { describe, expect, it } from "vitest";
import { authRedirect, reloadAfterLogin } from "@/lib/auth/redirect";
import { devViewAddress } from "@/lib/dev/viewAddress";
import { isActive } from "@/components/layout/isActive";

const WALLET = "GQEwLMrpyr9x99CnHFAnQhHrwm7a36Qc1FYEw9Cdp6kG";

describe("authRedirect", () => {
  it("waits until Privy is ready", () => {
    expect(authRedirect({ ready: false, authenticated: false, path: "/" })).toBeNull();
  });

  it("sends logged-out users from Home and Profile to /welcome", () => {
    expect(authRedirect({ ready: true, authenticated: false, path: "/" })).toBe("/welcome");
    expect(authRedirect({ ready: true, authenticated: false, path: "/profile" })).toBe("/welcome");
  });

  it("protects Activity and every buy and sell screen", () => {
    for (const path of ["/activity", "/buy/apple", "/sell/nvidia"]) {
      expect(authRedirect({ ready: true, authenticated: false, path })).toBe("/welcome");
      expect(authRedirect({ ready: true, authenticated: true, path })).toBeNull();
    }
    expect(authRedirect({ ready: true, authenticated: false, path: "/buyer" })).toBeNull(); // prefix means the folder
  });

  it("keeps Explore, asset pages and /welcome public", () => {
    for (const path of ["/explore", "/asset/apple", "/welcome"]) {
      expect(authRedirect({ ready: true, authenticated: false, path })).toBeNull();
    }
  });

  it("sends logged-in users from /welcome to Home and lets them stay elsewhere", () => {
    expect(authRedirect({ ready: true, authenticated: true, path: "/welcome" })).toBe("/");
    expect(authRedirect({ ready: true, authenticated: true, path: "/" })).toBeNull();
    expect(authRedirect({ ready: true, authenticated: true, path: "/profile" })).toBeNull();
  });

  it("lets the dev read-only view open Home, Activity, buy and sell, but not Profile", () => {
    for (const path of ["/", "/activity", "/buy/apple", "/sell/apple"]) {
      expect(authRedirect({ ready: true, authenticated: false, path, viewAddress: WALLET })).toBeNull();
    }
    expect(authRedirect({ ready: true, authenticated: false, path: "/profile", viewAddress: WALLET })).toBe("/welcome");
  });
});

describe("reloadAfterLogin", () => {
  it("reloads after a sign-in that just completed, never for users who were already signed in", () => {
    expect(reloadAfterLogin({ wasAlreadyAuthenticated: false })).toBe(true);
    expect(reloadAfterLogin({ wasAlreadyAuthenticated: true })).toBe(false);
  });
});

describe("devViewAddress", () => {
  it("is off in production builds", () => {
    expect(devViewAddress(WALLET, "production")).toBeNull();
  });
  it("accepts only Solana addresses in development", () => {
    expect(devViewAddress(WALLET, "development")).toBe(WALLET);
    expect(devViewAddress("<script>", "development")).toBeNull();
    expect(devViewAddress(null, "development")).toBeNull();
  });
});

describe("isActive", () => {
  it("matches Home exactly and keeps Explore active on asset pages", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/explore", "/")).toBe(false);
    expect(isActive("/asset/apple", "/explore")).toBe(true);
    expect(isActive("/profile", "/profile")).toBe(true);
  });
});

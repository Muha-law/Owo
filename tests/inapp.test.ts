import { describe, expect, it } from "vitest";
import { inAppBrowser, isIos } from "@/lib/browser/inApp";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

describe("inAppBrowser", () => {
  it("names the app for in-app browsers", () => {
    expect(inAppBrowser(`${IPHONE} Instagram 350.0.0.0`)).toBe("Instagram");
    expect(inAppBrowser(`${IPHONE} [FBAN/FBIOS;FBAV/480.0]`)).toBe("Facebook");
    expect(inAppBrowser(`${IPHONE} WhatsApp/24.1`)).toBe("WhatsApp");
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile Telegram-Android/11.5")).toBe("Telegram");
    expect(inAppBrowser(`${IPHONE} Twitter for iPhone/10.70`)).toBe("X");
  });
  it("leaves real browsers alone", () => {
    expect(inAppBrowser(`${IPHONE} Version/18.1 Safari/604.1`)).toBeNull();
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBeNull();
    expect(isIos(IPHONE)).toBe(true);
  });
});

/**
 * The app whose built-in browser this is, from the user agent, or null for a normal browser. In-app browsers often
 * block the storage and pop-ups that wallet sign-in needs.
 * shortcut: user-agent markers only; iOS WhatsApp and Telegram can open links in Safari's own view, which has no
 * marker and usually works, so those aren't flagged there.
 */
const APPS: [RegExp, string][] = [
  [/WhatsApp/i, "WhatsApp"],
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/Twitter|TwitterAndroid/i, "X"],
  [/Telegram/i, "Telegram"],
  [/\bLine\//, "LINE"],
  [/Snapchat/i, "Snapchat"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/LinkedInApp/i, "LinkedIn"],
];

export function inAppBrowser(ua: string): string | null {
  return APPS.find(([re]) => re.test(ua))?.[1] ?? null;
}

export const isIos = (ua: string) => /iPhone|iPad|iPod/.test(ua);

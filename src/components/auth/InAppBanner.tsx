"use client";

import { useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { inAppBrowser, isIos } from "@/lib/browser/inApp";

const noop = () => () => {};
/** The user agent in the browser, "" on the server (so the banner never renders there and hydration matches). */
export const useUserAgent = () => useSyncExternalStore(noop, () => navigator.userAgent, () => "");

/** Inside WhatsApp, Instagram, X and similar: suggest opening owó in the real browser, with the link to copy. */
export function InAppBanner() {
  const ua = useUserAgent();
  const [closed, setClosed] = useState(false);
  const app = inAppBrowser(ua);
  if (!app || closed) return null;
  const browser = isIos(ua) ? "Safari" : "Chrome";
  return (
    <div role="region" aria-label="Open in your browser" className="border-b border-line bg-brand-soft px-4 py-3 text-sm text-brand-deep">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1">
          You&apos;re in {app}&apos;s browser. For the best experience (and so your wallet can be set up), open owó in {browser}: copy the link and paste it there.
        </p>
        <CopyButton text={typeof window === "undefined" ? "" : window.location.href} what="link to this page" className="min-h-11 rounded-button bg-brand px-3 font-semibold text-white" />
        <button type="button" onClick={() => setClosed(true)} className="min-h-11 px-2 font-semibold underline">
          Not now
        </button>
      </div>
    </div>
  );
}

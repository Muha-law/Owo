"use client";

import { useEffect } from "react";

/** Registers public/sw.js (offline page only) in production builds. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {}); // the app works the same without it
    }
  }, []);
  return null;
}

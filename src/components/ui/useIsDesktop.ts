"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 768px)"; // Tailwind's md

/**
 * True at desktop widths. For desktop-only panels that run live work (quotes): CSS \`hidden\` would still mount them
 * on phones and poll for nothing. False on the server and during hydration.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}

"use client";

import { useFlags } from "./useFlags";

// Menu and icons from Owo App.dc.html. Auto-invest isn't built, so it has no link and shows "Soon".
const ICONS = {
  portfolio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  explore: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  autoinvest: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  payday: "M3 7h18v12H3zM3 11h18M7 15h4",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  settings: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
};

export const NAV: { label: string; short: string; href: string | null; icon: keyof typeof ICONS; flag?: "payday_enabled" }[] = [
  { label: "Portfolio", short: "Home", href: "/", icon: "portfolio" },
  { label: "Explore", short: "Explore", href: "/explore", icon: "explore" },
  { label: "Auto-invest", short: "Auto", href: null, icon: "autoinvest" },
  { label: "Payday", short: "Payday", href: "/payday", icon: "payday", flag: "payday_enabled" },
  { label: "Activity", short: "Activity", href: "/activity", icon: "activity" },
  { label: "Settings", short: "Profile", href: "/profile", icon: "settings" },
];

/** The menu without items whose feature flag is off. */
export function useNav() {
  const flags = useFlags();
  return NAV.filter((n) => !n.flag || flags?.[n.flag]);
}

export function NavIcon({ name, className = "" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  );
}

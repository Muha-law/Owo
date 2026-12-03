"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "./isActive";

type IconName = "home" | "explore" | "activity" | "profile";

// Only Explore exists in Milestone 1. The rest are shown, not linked, so nothing 404s.
const TABS: { label: string; href: string | null; icon: IconName }[] = [
  { label: "Home", href: null, icon: "home" },
  { label: "Explore", href: "/explore", icon: "explore" },
  { label: "Activity", href: null, icon: "activity" },
  { label: "Profile", href: null, icon: "profile" },
];

const PATHS: Record<IconName, string> = {
  home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z",
  explore: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5z",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

const ITEM = "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold";

export function BottomNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/asset/")) return null; // asset pages show their own Buy/Sell bar
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 h-[calc(76px+env(safe-area-inset-bottom))] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex h-[76px] items-stretch">
        {TABS.map(({ label, href, icon }) => (
          <li key={label} className="flex flex-1">
            {href ? (
              <Link
                href={href}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={`${ITEM} text-muted aria-[current=page]:text-brand`}
              >
                <Icon name={icon} />
                {label}
              </Link>
            ) : (
              <span aria-disabled="true" title="Coming soon" className={`${ITEM} text-muted`}>
                <Icon name={icon} />
                {label}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

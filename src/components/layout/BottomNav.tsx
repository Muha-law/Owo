"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "./isActive";

type IconName = "home" | "explore" | "activity" | "profile";

const TABS: { label: string; href: string | null; icon: IconName }[] = [
  { label: "Home", href: "/", icon: "home" },
  { label: "Explore", href: "/explore", icon: "explore" },
  { label: "Activity", href: "/activity", icon: "activity" },
  { label: "Profile", href: "/profile", icon: "profile" },
];

// Icons from docs/design/Home.dc.html.
const PATHS: Record<IconName, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  explore: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM20 20l-3.5-3.5",
  activity: "M4 6h16M4 12h16M4 18h10",
  profile: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM4 21a8 8 0 0 1 16 0",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

const ITEM = "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 pb-2.5 text-[11px] font-medium";

export function BottomNav() {
  const pathname = usePathname();
  // Asset pages show their own Buy/Sell bar; buy and sell screens are focused flows with a back button.
  if (["/asset/", "/buy/", "/sell/"].some((p) => pathname.startsWith(p)) || pathname === "/welcome") return null;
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
                className={`${ITEM} text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand`}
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

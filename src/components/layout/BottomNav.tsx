"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "./isActive";
import { NavIcon, useNav } from "./nav";

// Owo App.dc.html tabs, with the sidebar's icons so each tab reads at a glance; the active tab gets a bar on top.
const ITEM = "relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium";

export function BottomNav() {
  const pathname = usePathname();
  const nav = useNav();
  // Asset pages show their own Buy/Sell bar; buy and sell screens are focused flows with a back button.
  if (["/asset/", "/buy/", "/sell/"].some((p) => pathname.startsWith(p)) || pathname === "/welcome") return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="flex items-stretch">
        {nav.map(({ short, href, icon }) => {
          const active = href !== null && isActive(pathname, href);
          const body = (
            <>
              <span aria-hidden="true" className={`absolute top-0 h-[3px] w-6 rounded-b-sm ${active ? "bg-brand" : ""}`} />
              <NavIcon name={icon} className="size-[22px]" />
              {short}
            </>
          );
          return (
            <li key={short} className="flex flex-1">
              {href ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`${ITEM} text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand`}
                >
                  {body}
                </Link>
              ) : (
                <span aria-disabled="true" className={`${ITEM} text-subtle opacity-70`}>
                  {body}
                  <span className="sr-only"> (coming soon)</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

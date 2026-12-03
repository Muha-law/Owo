"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "./isActive";
import { NAV } from "./nav";

// Owo App.dc.html: five text tabs, the active one marked by a short bar above its label.
const ITEM = "flex min-h-11 flex-1 flex-col items-center gap-1 pt-2 pb-3.5 text-[11px] font-medium";
const BAR = "h-[3px] w-5 rounded-sm";

export function BottomNav() {
  const pathname = usePathname();
  // Asset pages show their own Buy/Sell bar; buy and sell screens are focused flows with a back button.
  if (["/asset/", "/buy/", "/sell/"].some((p) => pathname.startsWith(p)) || pathname === "/welcome") return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex items-stretch">
        {NAV.map(({ short, href }) => {
          const active = href !== null && isActive(pathname, href);
          return (
            <li key={short} className="flex flex-1">
              {href ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`${ITEM} text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand`}
                >
                  <span aria-hidden="true" className={`${BAR} ${active ? "bg-brand" : ""}`} />
                  {short}
                </Link>
              ) : (
                <span aria-disabled="true" className={`${ITEM} text-subtle`}>
                  <span aria-hidden="true" className={BAR} />
                  {short}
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

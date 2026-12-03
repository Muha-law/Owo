"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "./isActive";
import { Logo } from "@/components/brand/Logo";

// Only Explore exists in Milestone 1. The rest are shown, not linked, so nothing 404s.
const NAV = [
  { label: "Portfolio", href: null },
  { label: "Explore", href: "/explore" },
  { label: "Auto-invest", href: null },
  { label: "Activity", href: null },
  { label: "Settings", href: null },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 md:flex">
      <Link href="/explore" className="mb-8 inline-flex min-h-11 items-center px-3" aria-label="owó home">
        <Logo size={30} knockout="#FFFFFF" />
      </Link>
      <nav aria-label="Main">
        <ul className="space-y-1">
          {NAV.map(({ label, href }) => (
            <li key={label}>
              {href ? (
                <Link
                  href={href}
                  aria-current={isActive(pathname, href) ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-button px-3 font-medium text-muted hover:bg-bg hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand"
                >
                  {label}
                </Link>
              ) : (
                <span aria-disabled="true" className="flex min-h-11 items-center justify-between rounded-button px-3 font-medium text-muted">
                  {label}
                  <span className="text-xs">Soon</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}

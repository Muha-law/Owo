"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth/session";
import { Logo } from "@/components/brand/Logo";
import { shortAddress } from "@/lib/solana/address";
import { isActive } from "./isActive";

// Labels from Desktop.dc.html. "Settings" opens the profile page. Screens that don't exist yet aren't links.
const NAV = [
  { label: "Portfolio", href: "/" },
  { label: "Explore", href: "/explore" },
  { label: "Auto-invest", href: null },
  { label: "Activity", href: "/activity" },
  { label: "Settings", href: "/profile" },
] as const;

const ITEM = "flex h-11 items-center gap-3 rounded-xl px-3 text-sm";

export function Sidebar() {
  const pathname = usePathname();
  const { address } = useSession();
  return (
    <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col gap-7 border-r border-line bg-surface px-[18px] py-7 md:flex">
      <Link href="/" className="inline-flex min-h-11 items-center px-2" aria-label="owó home">
        <Logo size={30} knockout="#FFFFFF" />
      </Link>
      <nav aria-label="Main">
        <ul className="flex flex-col gap-1">
          {NAV.map(({ label, href }) => {
            const active = href !== null && isActive(pathname, href);
            const dot = <span aria-hidden="true" className={`size-2 rounded-full ${active ? "bg-brand" : "bg-[#C9CEC7]"}`} />;
            return (
              <li key={label}>
                {href ? (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`${ITEM} font-medium text-[#3E4741] hover:bg-bg aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand`}
                  >
                    {dot}
                    {label}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${ITEM} font-medium text-muted`}>
                    {dot}
                    {label}
                    <span className="ml-auto text-xs">Soon</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex-1" />
      {address && (
        <div className="flex flex-col gap-1 rounded-[14px] border border-line p-3">
          <span className="text-xs text-muted">Your wallet</span>
          <span className="font-mono text-[13px] font-semibold">{shortAddress(address)}</span>
          <a
            href={`https://solscan.io/account/${address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-brand hover:underline"
          >
            View on Solana explorer<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      )}
    </aside>
  );
}

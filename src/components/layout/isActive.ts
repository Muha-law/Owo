/** Asset pages live under Explore, so Explore stays highlighted there. */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/explore") return pathname.startsWith("/explore") || pathname.startsWith("/asset/");
  return pathname.startsWith(href);
}

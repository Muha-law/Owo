/** Asset pages live under Explore, so Explore stays highlighted there. Home ("/") matches exactly. */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/explore") return pathname.startsWith("/explore") || pathname.startsWith("/asset/");
  return pathname.startsWith(href);
}

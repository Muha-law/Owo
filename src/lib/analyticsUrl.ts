/** The page address we let Vercel Web Analytics see: no query string (Google sign-in returns codes there) and no payment link ids. */
export function analyticsUrl(url: string): string {
  const u = new URL(url);
  return u.origin + u.pathname.replace(/^\/(pay|payday)\/.+/, "/$1/[id]");
}

/** Pages that need a logged-in user. Explore and asset pages stay public. */
export const PROTECTED_PATHS = ["/", "/profile"] as const;

export interface AuthState {
  /** Privy has finished loading the session. Until then we neither redirect nor render private data. */
  ready: boolean;
  authenticated: boolean;
  path: string;
  /** Dev-only read-only wallet override (`?viewAddress=`); always null in production builds. */
  viewAddress?: string | null;
}

/** Where to send the user, or null to stay. Runs on the client: Privy keeps its token in the browser. */
export function authRedirect({ ready, authenticated, path, viewAddress }: AuthState): string | null {
  if (!ready) return null;
  const isProtected = (PROTECTED_PATHS as readonly string[]).includes(path);
  if (isProtected && !authenticated && !(path === "/" && viewAddress)) return "/welcome";
  if (path === "/welcome" && authenticated) return "/";
  return null;
}

/** Pages that need a logged-in user. Explore and asset pages stay public. */
export const PROTECTED_PATHS = ["/", "/profile", "/activity", "/weekly", "/payday"] as const;
/** Every page under these needs a logged-in user too. */
const PROTECTED_PREFIXES = ["/buy/", "/sell/", "/payday/"];
/** Where the dev read-only wallet view works (it never reaches Profile: there's nothing to show but the user's own account). */
const VIEW_ADDRESS_PATHS = ["/", "/activity", "/weekly"];

const matches = (path: string, exact: readonly string[], prefixes: readonly string[]) =>
  exact.includes(path) || prefixes.some((p) => path.startsWith(p));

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
  const isProtected = matches(path, PROTECTED_PATHS, PROTECTED_PREFIXES);
  const readOnly = !!viewAddress && matches(path, VIEW_ADDRESS_PATHS, PROTECTED_PREFIXES);
  if (isProtected && !authenticated && !readOnly) return "/welcome";
  if (path === "/welcome" && authenticated) return "/";
  return null;
}

/**
 * Privy 3.52's headless OAuth return races its own startup check: the Google sign-in succeeds and the tokens are
 * saved, but the startup check (begun before the tokens existed) then marks the user signed out until a reload.
 * So a sign-in that just completed reloads into Home. Never for an already-signed-in user (Privy also reports those
 * as "login complete" on every page load), or every page would reload forever.
 */
export function reloadAfterLogin(event: { wasAlreadyAuthenticated: boolean }): boolean {
  return !event.wasAlreadyAuthenticated;
}

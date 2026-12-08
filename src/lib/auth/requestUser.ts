import { verifyPrivyToken, verifyPrivyWallet } from "@/lib/auth/privyToken";

/** The logged-in Privy user id, from `Authorization: Bearer <Privy access token>`, or null. */
export async function userOf(request: Request): Promise<string | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return appId && token ? verifyPrivyToken(token, appId) : null;
}

/**
 * The logged-in user's own Solana wallet, from their Privy-signed identity token, or null. Read from the `privy-id-token`
 * header, else the cookie of the same name that Privy's SDK sets. `user` comes from the access token, so a cookie alone is never enough.
 */
export async function walletOf(request: Request, user: string): Promise<string | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!appId) return null;
  for (const token of identityTokens(request)) {
    const wallet = await verifyPrivyWallet(token, appId, user);
    if (wallet) return wallet;
  }
  return null;
}

export function identityTokens(request: Request): string[] {
  const cookie = request.headers.get("cookie")?.match(/(?:^|;\s*)privy-id-token=([^;]+)/)?.[1];
  return [request.headers.get("privy-id-token"), cookie].filter((t) => !!t) as string[];
}

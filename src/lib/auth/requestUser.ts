import { verifyPrivyToken, verifyPrivyWallet } from "@/lib/auth/privyToken";

/** The logged-in Privy user id, from `Authorization: Bearer <Privy access token>`, or null. */
export async function userOf(request: Request): Promise<string | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return appId && token ? verifyPrivyToken(token, appId) : null;
}

/** The logged-in user's own Solana wallet, from the `privy-id-token` header (signed by Privy), or null. */
export async function walletOf(request: Request, user: string): Promise<string | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const token = request.headers.get("privy-id-token");
  return appId && token ? verifyPrivyWallet(token, appId, user) : null;
}

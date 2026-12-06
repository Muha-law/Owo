import { userOf } from "@/lib/auth/requestUser";

/** Privy user ids allowed into /admin: ADMIN_USER_IDS, comma-separated (did:privy:...). Empty: nobody. */
export const adminIds = (env: Record<string, string | undefined> = process.env) =>
  new Set((env.ADMIN_USER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean));

/** The logged-in admin's id, or null (not logged in, or not on the list). */
export async function adminOf(request: Request): Promise<string | null> {
  const user = await userOf(request);
  return user && adminIds().has(user) ? user : null;
}

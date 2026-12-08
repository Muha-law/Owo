/**
 * The identity token to send: the one Privy's SDK already holds, else (or when `force`d) a new one. Privy's
 * getIdentityToken() calls /users/me every time, which answers 429 when called twice in a row, so it's the second choice.
 */
export async function pickIdentityToken(held: string | null, fetchNew: () => Promise<string | null>, force = false): Promise<string | null> {
  if (held && !force) return held;
  return (await fetchNew().catch(() => null)) ?? held;
}

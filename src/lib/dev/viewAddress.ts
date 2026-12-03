import { isSolanaAddress } from "@/lib/solana/address";

/**
 * Dev-only `?viewAddress=` override to show any public wallet read-only (screenshots, testing).
 * NODE_ENV is inlined at build time, so production builds always return null.
 */
export function devViewAddress(param: string | null, nodeEnv = process.env.NODE_ENV): string | null {
  if (nodeEnv === "production" || !param) return null;
  return isSolanaAddress(param) ? param : null;
}

"use client";

import { createContext, useContext } from "react";

/** What the app needs from login. Only PrivySession knows about Privy; everything else reads this. */
export interface Session {
  /** False when NEXT_PUBLIC_PRIVY_APP_ID isn't set: login buttons are disabled. */
  configured: boolean;
  /** Privy has loaded the session. Nothing private renders, and no redirect happens, before this. */
  ready: boolean;
  /** Privy didn't load within 8 seconds (often an ad blocker). Pages show a retry message instead of a skeleton. */
  loadFailed: boolean;
  authenticated: boolean;
  email: string | null;
  /** Google name, else the email's local part. */
  displayName: string | null;
  /** The user's Solana wallet (embedded, or an external one they connected). */
  address: string | null;
  /** True for Privy's embedded wallet: only that one can be exported. */
  embedded: boolean;
  loginWithEmail: () => void;
  loginWithGoogle: () => void;
  connectWallet: () => void;
  logout: () => Promise<void>;
  exportWallet: () => Promise<void>;
  /**
   * Signs (never sends) a transaction with the user's wallet: embedded wallets sign once the user confirms in our
   * sheet, external wallets (Phantom, Solflare) show their own approval popup. Returns the signed bytes.
   */
  signTransaction: (transaction: Uint8Array, chain?: "solana:mainnet" | "solana:devnet") => Promise<Uint8Array>;
  /** The wallet is connected and can sign. Privy lists it a moment after login; confirming before then would fail. */
  canSign: boolean;
  /** Privy access token for our own API (proves who the user is); null when logged out. */
  getAccessToken: () => Promise<string | null>;
  /** Privy identity token: proves to our API which wallets are the user's. `force` asks Privy for a new one. Null if it's off in the Privy dashboard. */
  getIdentityToken: (force?: boolean) => Promise<string | null>;
}

const noop = () => {};
const noSigner = async (): Promise<Uint8Array> => {
  throw new Error("Not logged in");
};
const asyncNoop = async () => {};

export const SIGNED_OUT: Session = {
  configured: false,
  ready: true,
  loadFailed: false,
  authenticated: false,
  email: null,
  displayName: null,
  address: null,
  embedded: false,
  loginWithEmail: noop,
  loginWithGoogle: noop,
  connectWallet: noop,
  logout: asyncNoop,
  exportWallet: asyncNoop,
  signTransaction: noSigner,
  canSign: false,
  getAccessToken: async () => null,
  getIdentityToken: async () => null,
};

export const SessionContext = createContext<Session>(SIGNED_OUT);

export function useSession(): Session {
  return useContext(SessionContext);
}

export function initials(name: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** First name for the greeting: "Ada Obi" → "Ada", "ada.obi@x.com" handled by displayName already. */
export function firstName(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] ?? null;
}

/** "Good morning" before 12, "Good afternoon" before 17, else "Good evening" (viewer's local time). */
export function greeting(hour: number): string {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

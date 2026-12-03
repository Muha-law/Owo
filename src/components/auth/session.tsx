"use client";

import { createContext, useContext } from "react";

/** What the app needs from login. Only PrivySession knows about Privy; everything else reads this. */
export interface Session {
  /** False when NEXT_PUBLIC_PRIVY_APP_ID isn't set: login buttons are disabled. */
  configured: boolean;
  /** Privy has loaded the session. Nothing private renders, and no redirect happens, before this. */
  ready: boolean;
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
}

const noop = () => {};
const asyncNoop = async () => {};

export const SIGNED_OUT: Session = {
  configured: false,
  ready: true,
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
};

export const SessionContext = createContext<Session>(SIGNED_OUT);

export function useSession(): Session {
  return useContext(SessionContext);
}

/** Buy buttons stay disabled this milestone; the label tells logged-out users what to do first. */
export function buyLabel(session: Session): string {
  return session.authenticated ? "Buying opens soon" : "Log in to buy";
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

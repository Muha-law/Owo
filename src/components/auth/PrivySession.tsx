"use client";

import { PrivyProvider, useLoginWithOAuth, usePrivy, type User } from "@privy-io/react-auth";
import { toSolanaWalletConnectors, useExportWallet } from "@privy-io/react-auth/solana";
import { SessionContext, SIGNED_OUT, type Session } from "./session";

// Read at build time; the app id is public by design (it identifies the app, it isn't a secret).
const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID;

/** The user's Solana wallet: the embedded one if they have it, else the first external one. */
function solanaWallet(user: User | null) {
  const wallets = (user?.linkedAccounts ?? []).filter(
    (a): a is Extract<typeof a, { type: "wallet" }> => a.type === "wallet" && a.chainType === "solana"
  );
  return wallets.find((w) => w.walletClientType === "privy") ?? wallets[0] ?? null;
}

function displayName(user: User | null): string | null {
  return user?.google?.name ?? user?.email?.address.split("@")[0] ?? user?.google?.email?.split("@")[0] ?? null;
}

function Bridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { initOAuth } = useLoginWithOAuth();
  const { exportWallet } = useExportWallet();
  const wallet = authenticated ? solanaWallet(user) : null;

  const session: Session = {
    configured: true,
    ready,
    authenticated,
    email: user?.email?.address ?? user?.google?.email ?? null,
    displayName: displayName(user),
    address: wallet?.address ?? null,
    embedded: wallet?.walletClientType === "privy",
    loginWithEmail: () => login({ loginMethods: ["email"] }),
    loginWithGoogle: () => void initOAuth({ provider: "google" }),
    connectWallet: () => login({ loginMethods: ["wallet"] }),
    logout,
    exportWallet: () => exportWallet(wallet ? { address: wallet.address } : undefined),
  };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** Wraps the app in Privy when an app id is set; otherwise everyone is signed out and login is disabled. */
export function PrivySession({ children }: { children: React.ReactNode }) {
  if (!APP_ID) return <SessionContext.Provider value={SIGNED_OUT}>{children}</SessionContext.Provider>;
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        loginMethods: ["email", "google", "wallet"],
        appearance: { walletChainType: "solana-only", accentColor: "#0B6B45" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" } },
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}

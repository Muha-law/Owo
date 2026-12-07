"use client";

import { useEffect, useState } from "react";
import { getIdentityToken, PrivyProvider, useLoginWithOAuth, usePrivy, useUser, type User } from "@privy-io/react-auth";
import { toSolanaWalletConnectors, useCreateWallet, useExportWallet, useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { reloadAfterLogin } from "@/lib/auth/redirect";
import { WalletSetupFailed } from "./WalletSetupFailed";
import { SessionContext, SIGNED_OUT, type Session } from "./session";

// Read at build time; the app id is public by design (it identifies the app, it isn't a secret).
const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
const LOAD_TIMEOUT_MS = 8_000;
/** Logged in but still no wallet after this long: Privy's automatic wallet creation failed (often Safari or an in-app browser). */
const WALLET_TIMEOUT_MS = 15_000;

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
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy();
  // Logged so a failed Google sign-in (often on the way back from Google) shows its reason in the console.
  const { initOAuth } = useLoginWithOAuth({
    onComplete: (event) => reloadAfterLogin(event) && window.location.replace("/"),
    onError: (error) => console.error("[auth] Google sign-in failed:", error),
  });
  const { refreshUser } = useUser();
  const { exportWallet } = useExportWallet();
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();
  const wallet = authenticated ? solanaWallet(user) : null;
  const connected = wallets.find((w) => w.address === wallet?.address);

  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  // No wallet a while after login: offer our own retry instead of Privy's dead-end error.
  const { createWallet } = useCreateWallet();
  const [walletMissing, setWalletMissing] = useState(false);
  const noWallet = ready && authenticated && !wallet;
  useEffect(() => {
    if (!noWallet) return;
    const timer = setTimeout(() => setWalletMissing(true), WALLET_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
      setWalletMissing(false);
    };
  }, [noWallet]);
  const retryWallet = () =>
    createWallet().then(
      () => setWalletMissing(false),
      (err: unknown) => {
        // It may have been made after all (the error then says the user already has one): reload to pick it up.
        if (err instanceof Error && /already/i.test(err.message)) window.location.reload();
        else throw err;
      }
    );

  // Once a day per browser: counts the sign-up and the active wallet for /admin (hashes and counts only).
  const address = wallet?.address;
  useEffect(() => {
    if (!authenticated || !address) return;
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem("owo:seen") === today) return;
    localStorage.setItem("owo:seen", today);
    void getAccessToken()
      .then((token) =>
        fetch("/api/events", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ wallet: address }) })
      )
      .catch(() => {});
  }, [authenticated, address, getAccessToken]);

  const session: Session = {
    configured: true,
    ready,
    loadFailed: !ready && timedOut,
    authenticated,
    email: user?.email?.address ?? user?.google?.email ?? null,
    displayName: displayName(user),
    address: wallet?.address ?? null,
    embedded: wallet?.walletClientType === "privy",
    loginWithEmail: () => login({ loginMethods: ["email"] }),
    loginWithGoogle: () => void initOAuth({ provider: "google" }).catch((err) => console.error("[auth] Google sign-in could not start:", err)),
    connectWallet: () => login({ loginMethods: ["wallet"] }),
    logout,
    exportWallet: () => exportWallet(wallet ? { address: wallet.address } : undefined),
    canSign: !!connected,
    getAccessToken,
    // Refreshed first: a token from before the wallet was created wouldn't list it.
    getIdentityToken: () => refreshUser().catch(() => null).then(() => getIdentityToken()),
    signTransaction: async (transaction, chain = "solana:mainnet") => {
      if (!connected) throw new Error("Wallet not connected");
      const { signedTransaction } = await signTransaction({
        transaction,
        wallet: connected,
        chain,
        // Our confirm sheet is the confirmation; Privy's own screen would ask a second time. External wallets
        // always show their popup. Signing only: Jupiter's /execute sends it.
        options: { uiOptions: { showWalletUIs: false } },
      });
      return signedTransaction;
    },
  };
  return (
    <SessionContext.Provider value={session}>
      {walletMissing && <WalletSetupFailed onRetry={retryWallet} onLogout={() => void logout()} />}
      {children}
    </SessionContext.Provider>
  );
}

/** Wraps the app in Privy when an app id is set; otherwise everyone is signed out and login is disabled. */
export function PrivySession({ children }: { children: React.ReactNode }) {
  if (!APP_ID) return <SessionContext.Provider value={SIGNED_OUT}>{children}</SessionContext.Provider>;
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        loginMethods: ["email", "google", "wallet"],
        appearance: { walletChainType: "solana-only", accentColor: "#0E6B45" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" } },
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}

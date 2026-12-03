"use client";

import { useSession } from "./session";

/** What a private page shows while sign-in loads: its skeleton, or after 8 seconds without Privy, a way out. */
export function AuthHold({ children }: { children: React.ReactNode }) {
  const { loadFailed } = useSession();
  if (!loadFailed) return children;
  return (
    <section role="alert" className="mx-auto max-w-md rounded-card border border-line bg-surface p-5 text-center">
      <p className="text-ink">We couldn&apos;t load sign-in. If you use an ad blocker, allow this site and try again.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-4 min-h-11 rounded-button bg-ink px-5 font-semibold text-surface"
      >
        Retry
      </button>
    </section>
  );
}

"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authRedirect } from "@/lib/auth/redirect";
import { useSession } from "./session";

/** Sends the user where authRedirect says. Returns true while the page should hold back (loading or leaving). */
export function useAuthRedirect(viewAddress: string | null = null): boolean {
  const { ready, authenticated } = useSession();
  const path = usePathname();
  const router = useRouter();
  const target = authRedirect({ ready, authenticated, path, viewAddress });
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  return !ready || target !== null;
}

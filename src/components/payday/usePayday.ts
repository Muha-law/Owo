"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";
import type { OwnerRequest } from "@/lib/payday/request";
import type { SplitRule } from "@/lib/payday/split";

export interface PaydayData {
  requests: OwnerRequest[];
  rule: SplitRule | null;
}

/** The user's links and split rule; reloads on focus. `on` false: not loaded (signed out, or Payday is off). */
export function usePayday(on: boolean) {
  const { getAccessToken } = useSession();
  const [data, setData] = useState<PaydayData | null>(null);
  const [failed, setFailed] = useState(false);
  /** Calls /api/payday<path> as the logged-in user. */
  const call = useCallback(
    async (path = "", init?: RequestInit) => {
      const token = await getAccessToken();
      return fetch(`/api/payday${path}`, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...init?.headers } });
    },
    [getAccessToken]
  );
  const reload = useCallback(
    () =>
      call()
        .then(async (res) => (res.ok ? setData((await res.json()) as PaydayData) : setFailed(true)))
        .catch(() => setFailed(true)),
    [call]
  );
  useEffect(() => {
    if (!on) return;
    void reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [on, reload]);
  return { data, setData, failed, reload, call };
}

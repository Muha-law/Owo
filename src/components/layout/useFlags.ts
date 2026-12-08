"use client";

import { useEffect, useState } from "react";
import type { Flag } from "@/lib/flags";
import { getJson } from "@/lib/getJson";

type Flags = Record<Flag, boolean>;
let shared: Promise<Flags | null> | null = null;

/** Feature flags from /api/flags, fetched once per page load; null until loaded (features stay hidden). */
export function useFlags(): Flags | null {
  const [flags, setFlags] = useState<Flags | null>(null);
  useEffect(() => {
    let live = true;
    (shared ??= getJson<Flags>("/api/flags")).then((f) => live && setFlags(f));
    return () => {
      live = false;
    };
  }, []);
  return flags;
}

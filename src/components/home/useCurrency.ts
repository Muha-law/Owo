"use client";

import { useSyncExternalStore } from "react";
import type { DisplayCurrency } from "@/lib/format";

const KEY = "owo.currency";
const listeners = new Set<() => void>();

function read(): DisplayCurrency {
  try {
    return localStorage.getItem(KEY) === "NGN" ? "NGN" : "USD";
  } catch {
    return "USD"; // storage blocked (private mode): fall back to the default
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The USD/NGN choice on Home, remembered in this browser. */
export function useCurrency(): [DisplayCurrency, (c: DisplayCurrency) => void] {
  const currency = useSyncExternalStore(subscribe, read, () => "USD" as const);
  const set = (c: DisplayCurrency) => {
    try {
      localStorage.setItem(KEY, c);
    } catch {
      // not remembered, but the toggle still works for this page view below
    }
    listeners.forEach((l) => l());
  };
  return [currency, set];
}

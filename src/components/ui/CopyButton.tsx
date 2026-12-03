"use client";

import { useState } from "react";

/** `what` names the copied thing for screen readers, e.g. "mint address". A `className` replaces the default look. */
export function CopyButton({ text, what, className = "" }: { text: string; what: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the address is still shown to select.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={className || "min-h-11 rounded-button border border-line bg-surface px-3 text-sm font-semibold"}
    >
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      <span className="sr-only"> {what}</span>
    </button>
  );
}

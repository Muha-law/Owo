/** A tap-to-open explanation (works on touch, unlike a hover tooltip): an "i" button that reveals the text below it. */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group inline">
      <summary
        aria-label={label}
        className="inline-flex size-5 cursor-pointer list-none items-center justify-center rounded-full border border-line-strong align-middle font-serif text-[11px] font-semibold text-muted [&::-webkit-details-marker]:hidden"
      >
        i
      </summary>
      <span className="mt-1.5 block rounded-xl bg-hover p-3 text-xs leading-relaxed font-normal text-ink-2">{children}</span>
    </details>
  );
}

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { PriceAttribution } from "@/components/layout/PriceAttribution";

const PROSE =
  "flex flex-col gap-3 leading-relaxed text-ink-2 [&_a]:text-brand [&_a]:underline [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:tracking-[-0.03em] [&_h1]:text-ink [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mt-1.5 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5";

/** Privacy, Terms and Risks: public, static. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-8">
      <header className="mb-6">
        <Link href="/" aria-label="owó home" className="inline-flex min-h-11 items-center">
          <Logo size={28} />
        </Link>
      </header>
      <main>
        <p role="note" className="mb-6 rounded-button bg-warn-bg px-4 py-3 text-sm font-semibold text-warn-ink">
          Draft, not reviewed by a lawyer. Last changed 8 December 2026.
        </p>
        <article className={PROSE}>{children}</article>
      </main>
      <PriceAttribution />
    </div>
  );
}

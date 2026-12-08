import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";

export const FOOTER_LINK = "inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline";

/** Privacy, Terms, Risks and the contact address, for footers and Profile. */
export function LegalLinks() {
  return (
    <>
      <Link href="/privacy" className={FOOTER_LINK}>
        Privacy
      </Link>
      <Link href="/terms" className={FOOTER_LINK}>
        Terms
      </Link>
      <Link href="/risks" className={FOOTER_LINK}>
        Risks
      </Link>
      {CONTACT_EMAIL && (
        <a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>
          {CONTACT_EMAIL}
        </a>
      )}
    </>
  );
}

/** The contact address inside a sentence. */
export function Contact() {
  return CONTACT_EMAIL ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : <strong>[contact email to be added]</strong>;
}

import { notFound } from "next/navigation";
import { SponsorTest } from "@/components/sponsor/SponsorTest";

/** Development-only hand test of sponsored network fees (Phase 1). */
export default function SponsorTestPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SponsorTest />;
}

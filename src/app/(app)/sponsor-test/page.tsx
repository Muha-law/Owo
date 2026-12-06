import { notFound } from "next/navigation";
import { SponsorTest } from "@/components/sponsor/SponsorTest";
import { sponsorNetwork } from "@/lib/sponsor/network";

/** Hand test of sponsored network fees. Only when the server sets SPONSOR_NETWORK; never in production builds. */
export default function SponsorTestPage() {
  const net = sponsorNetwork();
  if (!net) notFound();
  return <SponsorTest network={net.name} swaps={net.swaps} />;
}

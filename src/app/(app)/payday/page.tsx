import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { PaydayView } from "@/components/payday/PaydayView";
import { flagOn } from "@/lib/flags";

export const metadata: Metadata = { title: "Payday" };

async function Gate() {
  if (!(await flagOn("payday_enabled"))) notFound();
  return <PaydayView />;
}

export default function PaydayPage() {
  return (
    <>
      <Suspense fallback={<span className="block h-64 animate-pulse rounded-card bg-line" aria-hidden="true" />}>
        <Gate />
      </Suspense>
      <PriceAttribution />
    </>
  );
}

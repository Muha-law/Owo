import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { SplitView } from "@/components/payday/SplitView";
import { flagOn } from "@/lib/flags";

export const metadata: Metadata = { title: "Apply your split" };

async function Gate({ params }: { params: PageProps<"/payday/[id]">["params"] }) {
  const { id } = await params;
  if (!(await flagOn("payday_enabled"))) notFound();
  return <SplitView id={id} />;
}

export default function SplitPage({ params }: PageProps<"/payday/[id]">) {
  return (
    <>
      <Suspense fallback={<span className="block h-64 animate-pulse rounded-card bg-line" aria-hidden="true" />}>
        <Gate params={params} />
      </Suspense>
      <PriceAttribution />
    </>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { PayView } from "@/components/payday/PayView";
import { flagOn } from "@/lib/flags";

export const metadata: Metadata = { title: "Payment request", robots: { index: false } };

/** Hidden entirely while Payday is off. The request itself loads client-side, polled until paid. */
async function View({ params }: { params: PageProps<"/pay/[id]">["params"] }) {
  const { id } = await params;
  if (!(await flagOn("payday_enabled"))) notFound();
  return <PayView id={id} />;
}

export default function PayPage({ params }: PageProps<"/pay/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[560px] px-4 py-8">
      <div className="mb-6 flex justify-center">
        <Logo size={28} />
      </div>
      <Suspense fallback={<span className="mx-auto block h-96 max-w-md animate-pulse rounded-card bg-line" aria-hidden="true" />}>
        <View params={params} />
      </Suspense>
      <PriceAttribution />
    </main>
  );
}

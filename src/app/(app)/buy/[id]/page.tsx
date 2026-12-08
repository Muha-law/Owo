import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { TradeScreen, TradeScreenSkeleton } from "@/components/trade/TradeScreen";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import { REGISTRY } from "@/lib/assets/registry";

export function generateStaticParams() {
  return REGISTRY.filter((a) => a.kind !== "cash").map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: PageProps<"/buy/[id]">): Promise<Metadata> {
  const asset = await findKnownAsset((await params).id);
  return { title: asset ? `Buy ${asset.name}` : "Not found" };
}

async function Screen({ params }: { params: PageProps<"/buy/[id]">["params"] }) {
  const asset = await findKnownAsset((await params).id);
  if (!asset || asset.kind === "cash" || !(await isListed(asset.id))) notFound();
  return <TradeScreen asset={asset} side="buy" />;
}

export default function BuyPage({ params }: PageProps<"/buy/[id]">) {
  // Params and ?viewAddress= (dev only) are read behind this boundary, so the shell is instant.
  return (
    <>
      <Suspense fallback={<TradeScreenSkeleton />}>
        <Screen params={params} />
      </Suspense>
      <PriceAttribution />
    </>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssetView } from "@/components/asset/AssetView";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import { REGISTRY } from "@/lib/assets/registry";

export function generateStaticParams() {
  return REGISTRY.map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: PageProps<"/asset/[id]">): Promise<Metadata> {
  const asset = await findKnownAsset((await params).id);
  return { title: asset ? `${asset.name} (${asset.ticker})` : "Not found" };
}

async function View({ params }: { params: PageProps<"/asset/[id]">["params"] }) {
  const asset = await findKnownAsset((await params).id);
  if (!asset) notFound();
  // Static shell from the registry; live prices load client-side so the build never calls CoinGecko.
  // Under the liquidity floor: viewable (holders sell from here), not buyable.
  return <AssetView asset={asset} canBuy={await isListed(asset.id)} />;
}

export default function AssetPage({ params }: PageProps<"/asset/[id]">) {
  return (
    <>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-card bg-line" aria-hidden="true" />}>
        <View params={params} />
      </Suspense>
      <PriceAttribution charts />
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssetView } from "@/components/asset/AssetView";
import { PriceAttribution } from "@/components/layout/PriceAttribution";
import { REGISTRY, findAsset } from "@/lib/assets/registry";

export function generateStaticParams() {
  return REGISTRY.map((a) => ({ id: a.id }));
}

export async function generateMetadata({ params }: PageProps<"/asset/[id]">): Promise<Metadata> {
  const asset = findAsset((await params).id);
  return { title: asset ? `${asset.name} (${asset.ticker})` : "Not found" };
}

export default async function AssetPage({ params }: PageProps<"/asset/[id]">) {
  const asset = findAsset((await params).id);
  if (!asset) notFound();
  // Static shell from the registry; live prices load client-side so the build never calls CoinGecko.
  return (
    <>
      <AssetView asset={asset} />
      <PriceAttribution charts />
    </>
  );
}

import type { Metadata } from "next";
import { ExploreView } from "@/components/explore/ExploreView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PriceAttribution } from "@/components/layout/PriceAttribution";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Stocks, funds and gold" title="Explore" />
      <ExploreView />
      <PriceAttribution />
    </div>
  );
}

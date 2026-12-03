import type { Metadata } from "next";
import { ExploreView } from "@/components/explore/ExploreView";
import { PriceAttribution } from "@/components/layout/PriceAttribution";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Explore</h1>
      <ExploreView />
      <PriceAttribution />
    </div>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeSkeleton, HomeView } from "@/components/home/HomeView";
import { PriceAttribution } from "@/components/layout/PriceAttribution";

export const metadata: Metadata = { title: "Home" };

export default function Home() {
  return (
    <>
      {/* HomeView reads ?viewAddress= (dev only), so it renders in the browser behind this boundary. */}
      <Suspense fallback={<HomeSkeleton />}>
        <HomeView />
      </Suspense>
      <PriceAttribution />
    </>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { ActivitySkeleton, ActivityView } from "@/components/activity/ActivityView";
import { PriceAttribution } from "@/components/layout/PriceAttribution";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <>
      {/* ActivityView reads ?viewAddress= (dev only), so it renders in the browser behind this boundary. */}
      <Suspense fallback={<ActivitySkeleton />}>
        <ActivityView />
      </Suspense>
      <PriceAttribution />
    </>
  );
}

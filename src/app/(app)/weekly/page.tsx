import { Suspense } from "react";
import type { Metadata } from "next";
import { WeeklySkeleton, WeeklyView } from "@/components/weekly/WeeklyView";

export const metadata: Metadata = { title: "Your week" };

export default function WeeklyPage() {
  return (
    // WeeklyView reads ?viewAddress= (dev only), so it renders in the browser behind this boundary.
    <Suspense fallback={<WeeklySkeleton />}>
      <WeeklyView />
    </Suspense>
  );
}

import { Suspense } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="md:flex">
      {/* Both read the path, which isn't known at build time on /payday/[id]. */}
      <Suspense>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1">
        {/* Mobile: bottom padding clears the tab bar plus the home-indicator inset. */}
        <div className="mx-auto w-full max-w-[1280px] px-4 pt-7 pb-[calc(76px+2.5rem+env(safe-area-inset-bottom))] md:px-8 md:pb-8">
          {children}
        </div>
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
    </div>
  );
}

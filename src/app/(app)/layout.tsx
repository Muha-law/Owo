import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="md:flex">
      <Sidebar />
      <main className="min-w-0 flex-1">
        {/* Mobile: bottom padding clears the 76px tab bar plus the home-indicator inset. */}
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-[calc(76px+2.5rem+env(safe-area-inset-bottom))] md:px-8 md:pt-10 md:pb-10">
          {children}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

import { AssetNotFound } from "@/components/asset/AssetNotFound";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";

// Root 404 (unmatched URLs, and unknown /asset/:id via src/proxy.ts). Renders outside the (app)
// layout, so it brings the same shell itself.
export default function NotFound() {
  return (
    <div className="md:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 pb-[calc(76px+2.5rem)] md:px-8 md:pb-10">
        <AssetNotFound />
      </main>
      <BottomNav />
    </div>
  );
}

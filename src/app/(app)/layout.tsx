import { Sidebar } from "@/components/layout/Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="md:flex">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 md:px-8 md:pt-10">{children}</div>
      </main>
    </div>
  );
}

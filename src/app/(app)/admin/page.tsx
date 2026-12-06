import type { Metadata } from "next";
import { AdminView } from "@/components/admin/AdminView";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

/** Only admins (ADMIN_USER_IDS) get any data: the API answers 404 to everyone else, and so does this page. */
export default function AdminPage() {
  return <AdminView />;
}

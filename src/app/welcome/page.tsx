import type { Metadata } from "next";
import { WelcomeView } from "@/components/welcome/WelcomeView";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage() {
  return <WelcomeView />;
}

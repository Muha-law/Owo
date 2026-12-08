import { InAppBanner } from "@/components/auth/InAppBanner";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteAnalytics } from "@/components/layout/SiteAnalytics";
import { PrivySession } from "@/components/auth/PrivySession";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: { default: "owó", template: "%s · owó" },
  description: "Hold dollars and tokens that track US stocks, ETFs and gold. Self-custodial, on Solana.",
  applicationName: "owó",
  appleWebApp: { capable: true, title: "owó", statusBarStyle: "default" }, // full screen from the iOS home screen
  other: { "apple-mobile-web-app-capable": "yes" }, // Next emits only mobile-web-app-capable; older iOS needs this one
};

export const viewport: Viewport = { themeColor: "#F4F4EF", viewportFit: "cover" }; // cover: lets the tab bar use safe-area insets

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: wallet extensions (e.g. Bybit) add data-* attributes to <html> before React loads.
    // It covers this element's own attributes only, not its children.
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg font-sans text-ink">
        <InAppBanner />
        <PrivySession>{children}</PrivySession>
        <ServiceWorker />
        <SiteAnalytics />
      </body>
    </html>
  );
}

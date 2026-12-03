import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { PrivySession } from "@/components/auth/PrivySession";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], weight: ["600", "700", "800"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "owó", template: "%s · owó" },
  description: "Hold dollars, US stocks, ETFs and gold. Self-custodial, on Solana.",
  applicationName: "owó",
  appleWebApp: { capable: true, title: "owó", statusBarStyle: "default" }, // full screen from the iOS home screen
  other: { "apple-mobile-web-app-capable": "yes" }, // Next emits only mobile-web-app-capable; older iOS needs this one
};

export const viewport: Viewport = { themeColor: "#F5F6F2", viewportFit: "cover" }; // cover: lets the tab bar use safe-area insets

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: wallet extensions (e.g. Bybit) add data-* attributes to <html> before React loads.
    // It covers this element's own attributes only, not its children.
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg font-sans text-ink">
        <PrivySession>{children}</PrivySession>
        <ServiceWorker />
      </body>
    </html>
  );
}

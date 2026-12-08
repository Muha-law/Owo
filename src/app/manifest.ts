import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "owó",
    short_name: "owó",
    description: "Hold dollars and tokens that track US stocks, ETFs and gold. Self-custodial, on Solana.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#0E6B45",
    background_color: "#F4F4EF",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

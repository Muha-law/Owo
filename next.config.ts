import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * The browser only talks to our own API and to Privy (login and embedded wallet). Jupiter, CoinGecko and the Solana RPC
 * are called from the server. Privy's hosts are from docs.privy.io/security/implementation-guide/content-security-policy.
 * shortcut: 'unsafe-inline' scripts because nonces need dynamic rendering (incompatible with our prerendered shells);
 * switch to the experimental SRI hashes once they're stable.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:", // Privy's login modal shows wallet and provider logos from its own hosts
  "font-src 'self'", // next/font serves Inter and Manrope from our origin
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "child-src https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org",
  "frame-src https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://challenges.cloudflare.com",
  [
    "connect-src 'self' https://auth.privy.io wss://relay.walletconnect.com wss://relay.walletconnect.org wss://www.walletlink.org",
    "https://*.rpc.privy.systems https://explorer-api.walletconnect.com https://api.mainnet-beta.solana.com",
  ].join(" "),
  "worker-src 'self'",
  "manifest-src 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Asset logos: CoinGecko's /coins/markets "image" URLs, resized by next/image (served from our origin).
  images: { remotePatterns: [{ protocol: "https", hostname: "coin-images.coingecko.com", pathname: "/coins/images/**" }] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
};

export default nextConfig;

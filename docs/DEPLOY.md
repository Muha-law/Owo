# Deploying owó to Vercel

The app needs nothing from the local disk at runtime: every key comes from environment variables, and icons, the
manifest, the offline page and the service worker are built from the repo.

## 1. Import the project

1. Push this repo to GitHub (or GitLab / Bitbucket).
2. On vercel.com: **Add New… → Project**, pick the repo. Vercel detects Next.js; keep the default build command
   (`next build`), output and install settings. Node 22 or newer (Settings → General → Node.js Version).

## 2. Environment variables

Settings → Environment Variables. Add each for **Production** (and Preview if you use preview deployments).

| Name | Required | Who sees it | Value |
|---|---|---|---|
| `COINGECKO_API_KEY` | Yes | **Server only** | Your CoinGecko key. Never prefix with `NEXT_PUBLIC_` |
| `COINGECKO_PLAN` | Yes | Server only | `pro` or `demo`, matching the key |
| `SOLANA_RPC_URL` | Yes | **Server only** (contains the Helius key) | e.g. `https://mainnet.helius-rpc.com/?api-key=…`. Must support `getTransactionsForAddress` for Activity |
| `JUPITER_API_KEY` | Recommended | **Server only** | Jupiter developer portal key. Without it all users share 0.5 requests a second |
| `NEXT_PUBLIC_PRIVY_APP_ID` | Yes | Public (sent to the browser by design) | Privy dashboard → App settings → Basics → App ID |
| `NEXT_PUBLIC_APP_URL` | No | Public | Unused by the code today |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | For "Notify me" | **Server only** | Add **Upstash Redis** from Vercel's Marketplace (Storage → Create → Upstash Redis → connect to this project). If it adds `KV_REST_API_URL` / `KV_REST_API_TOKEN` instead, those are read too. Without either, "Notify me" returns an error in production |
| `ADMIN_TOKEN` | Optional | **Server only** | A long random string. `GET /api/admin/interest` with `Authorization: Bearer <ADMIN_TOKEN>` returns the interest count per stock; without it the route is 404 |

`NEXT_PUBLIC_` values are baked into the browser bundle at build time, so **redeploy after changing one**. Server-only
values are read at request time.

## 3. Privy dashboard

Without this step login fails on the Vercel domain.

1. dashboard.privy.io → your app → **Configuration → App settings → Domains**.
2. Under **Allowed origins** choose **Web & mobile web** and add your production origin, with `https://` and no path,
   e.g. `https://owo.vercel.app`. Add a custom domain too if you use one (both `https://example.com` and
   `https://www.example.com` if both serve the app).
3. Privy refuses generic wildcards such as `https://*.vercel.app`, so preview deployments can't log in unless you add
   each preview URL. Test login on the production URL.
4. Google login: if **App settings → Advanced → Allowed OAuth redirect URLs** lists any URLs, add the production URL
   there too (exact match, `https://`). If the list is empty, any allowed domain works.

## 4. Deploy and check

1. Click **Deploy**. When it's live:
2. `https://<your-domain>/api/health` returns `{"status":"ok",…}`.
3. Explore shows live prices (CoinGecko key works); an asset page shows the fair price check.
4. Log in with email; Home shows your wallet; a buy screen shows a live quote (Jupiter works).
5. Response headers (DevTools → Network → the document) include `Content-Security-Policy`, `X-Content-Type-Options:
   nosniff`, `Referrer-Policy` and `Strict-Transport-Security`.
6. Chrome on Android offers **Install app**; DevTools → Application → Manifest shows no installability errors.

## Security notes

- The CSP is in `next.config.ts`. The browser only talks to this site and Privy (plus WalletConnect relays for external
  wallets); CoinGecko, Jupiter and the Solana RPC are called from the server, so they are not in `connect-src`.
  Retest login and signing after upgrading `@privy-io/react-auth` (Privy may add hosts).
- `?viewAddress=` (read-only view of any wallet) is compiled out of production builds.
- The service worker (`public/sw.js`) caches only `offline.html` and one icon. Prices, balances and API responses are
  never cached.

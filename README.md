# owó

Self-custodial dollar investing for Nigerians on Solana: hold USDC, fractions of tokenized
US stocks and ETFs (xStocks) and tokenized gold, shown in USD and NGN. CoinGecko is the data
layer for every price, chart and naira value.

Built so far: the foundation and CoinGecko data layer (Milestone 1), Explore (1.1), and the asset page with a live
chart, the fair price check and Solana liquidity (Milestone 2), and login with a Solana wallet plus the real portfolio
on Home (Milestone 3). There are no transactions yet.

## Run

Needs Node 22+ and npm.

```bash
npm install
cp .env.example .env.local   # COINGECKO_API_KEY (+ COINGECKO_PLAN), NEXT_PUBLIC_PRIVY_APP_ID, SOLANA_RPC_URL
npm run dev                  # http://localhost:3000
```

The app starts without keys. Routes that need CoinGecko or the Solana RPC return `503 config_error` until they're set,
and the login buttons stay disabled without a Privy app id.

In development only, `/?viewAddress=<solana address>` shows any public wallet on Home, read-only. Production builds
ignore it.

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next route types, then runs `tsc --noEmit` |
| `npm test` | Vitest. Network is mocked, so no key is needed |
| `npx tsx scripts/screenshot.ts [baseUrl] [outDir] [--at=ISO] [--click=Name] [--tag=x] [paths...]` | Screenshots pages (default `explore`) at 390px and 1440px with the installed Chrome. `--at` pins the clock, e.g. a Saturday for the closed-market state. Server must be running |
| `npx tsx scripts/verify-registry.ts` | Checks every launch asset's CoinGecko ID, Solana mint and live USD/NGN price |

## API

| Route | Returns |
|---|---|
| `GET /api/health` | `{ status, timestamp, version }` |
| `GET /api/assets?kind=stock\|etf\|commodity\|cash` | Registry assets with `quote: { priceUsd, priceNgn, change24hPct, lastUpdatedAt }` |
| `GET /api/assets/:id` | One asset with its quote, market stats, issuer, description and Solana liquidity |
| `GET /api/assets/:id/fairprice` | `{ xstock, reference, result: { status, diffPct, direction } }`: the Solana xStock price against other issuers' volume-weighted price from `/rwas/{id}/tickers` (xStocks tokens left out); falls back to CoinGecko's all-issuer RWA price on Demo or thin data |
| `GET /api/assets/:id/chart?range=1D\|1W\|1M\|1Y\|All` | `{ id, range, days, prices: [timestampMs, priceUsd][] }` |
| `GET /api/wallet/:address/balances` | `{ address, balances: { assetId: amount } }`: registry tokens only, from SPL Token and Token-2022, in UI units. Limited to 60 requests a minute per IP (429 with `retry-after`) |

Errors look like `{ error: { code, message } }`. The message is always the generic user-facing text; the detail is only in the server log (`[api] ...`). 400 means bad input, 404 an unknown asset, 503 a missing
key or a CoinGecko rate limit (with `retry-after`), 502 any other CoinGecko failure, and 504 a timeout.
Data is never mocked or filled in. A missing price is `null`.

## Layout

- `src/lib/config/env.ts`: Zod-validated env, read lazily
- `src/lib/coingecko/`: client (timeout, typed errors, TTL cache) and one file per data area (`prices`, `markets`, `coins`, `charts`, `rwa`, `onchain`)
- `src/lib/assets/registry.ts`: curated launch list. IDs and mints were resolved through the API
- `src/lib/market/hours.ts`: NYSE open/closed
- `src/lib/fairprice/`: fair price check (pure `checkFairPrice`, thresholds 0.5% / 1.5%) and its data service
- `src/lib/liquidity/thresholds.ts`: Deep / Okay / Thin thresholds and how many pools count
- `src/lib/solana/balances.ts`: wallet balances over plain JSON-RPC (server only; the RPC URL holds the key)
- `src/lib/portfolio/value.ts`: holdings valuation, 24h change, 7-day history of current holdings
- `src/components/auth/`: Privy is used only in `PrivySession.tsx`; the rest of the app reads `useSession()`
- `src/proxy.ts`: unknown `/asset/:id` gets a real 404 (with Cache Components the page shell otherwise streams with 200)
- `tests/fixtures/`: trimmed real CoinGecko and Solana RPC responses the types were written from
- `docs/design/`: approved mock-ups (read its README); the visual source of truth

Prices by [CoinGecko](https://www.coingecko.com). Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/)
(Apache-2.0; the notice is shown under every chart and the link in the page footer).

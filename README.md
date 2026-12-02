# owó

Self-custodial dollar investing for Nigerians on Solana: hold USDC, fractions of tokenized
US stocks and ETFs (xStocks) and tokenized gold, shown in USD and NGN. CoinGecko is the data
layer for every price, chart and naira value.

Milestone 1 covers the foundation, design tokens, the CoinGecko data layer, and the Explore screen.
There is no wallet, swap or auth yet.

## Run

Needs Node 22+ and npm.

```bash
npm install
cp .env.example .env.local   # add COINGECKO_API_KEY, set COINGECKO_PLAN=demo for a Demo key
npm run dev                  # http://localhost:3000/explore
```

The app starts without a key. Routes that need CoinGecko return `503 config_error` until you set one.

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next route types, then runs `tsc --noEmit` |
| `npm test` | Vitest. Network is mocked, so no key is needed |
| `npx tsx scripts/screenshot.ts [baseUrl] [outDir]` | Screenshots /explore at 390px and 1440px with the installed Chrome (server must be running) |
| `npx tsx scripts/verify-registry.ts` | Checks every launch asset's CoinGecko ID, Solana mint and live USD/NGN price |

## API

| Route | Returns |
|---|---|
| `GET /api/health` | `{ status, timestamp, version }` |
| `GET /api/assets?kind=stock\|etf\|commodity\|cash` | Registry assets with `quote: { priceUsd, priceNgn, change24hPct, lastUpdatedAt }` |
| `GET /api/assets/:id` | One asset with its quote and market stats |
| `GET /api/assets/:id/chart?range=1D\|1W\|1M\|1Y\|All` | `{ id, range, days, prices: [timestampMs, priceUsd][] }` |

Errors look like `{ error: { code, message } }`. The message is always the generic user-facing text; the detail is only in the server log (`[api] ...`). 400 means bad input, 404 an unknown asset, 503 a missing
key or a CoinGecko rate limit (with `retry-after`), 502 any other CoinGecko failure, and 504 a timeout.
Data is never mocked or filled in. A missing price is `null`.

## Layout

- `src/lib/config/env.ts`: Zod-validated env, read lazily
- `src/lib/coingecko/`: client (timeout, typed errors, TTL cache) and one file per data area (`prices`, `markets`, `coins`, `charts`, `rwa`)
- `src/lib/assets/registry.ts`: curated launch list. IDs and mints were resolved through the API
- `src/lib/market/hours.ts`: NYSE open/closed
- `tests/fixtures/`: trimmed real CoinGecko responses the types were written from

Prices by [CoinGecko](https://www.coingecko.com).

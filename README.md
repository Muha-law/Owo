# owó

**Own US stocks and dollars from Nigeria, in a wallet nobody can freeze.** Fractions of Apple, Nvidia, ETFs and gold
from $0.50, priced in naira and dollars, held in your own Solana wallet.

**Live app:** _[link coming soon]_ · **Demo video:** _[link coming soon]_

## Problem and solution

Nigerians want dollar assets to protect savings from naira inflation. Today's apps are **custodial**: they hold your
shares, charge wide FX spreads, and accounts can be frozen when regulation shifts.

owó gives every user a **self-custodial Solana wallet** (email or Google login, no seed phrase) and lets them buy
tokenized US stocks (xStocks), ETFs and gold with USDC through Jupiter. Each asset page includes a **fair price check**:
the xStock's price compared against the same stock from other issuers, so users can see when they'd overpay.
Everything is real: mainnet, live CoinGecko data, real swaps and on-chain history.

## Screenshots

| | Mobile | Desktop |
|---|---|---|
| Home | <img src="docs/screenshots/home-390-top.png" width="220"> | <img src="docs/screenshots/home-1440-top.png" width="520"> |
| Explore | <img src="docs/screenshots/explore-390-top.png" width="220"> | <img src="docs/screenshots/explore-1440-top.png" width="520"> |
| Asset + fair price check | <img src="docs/screenshots/asset-nvidia-390-top.png" width="220"> | <img src="docs/screenshots/asset-nvidia-1440-top.png" width="520"> |
| Buy confirm | <img src="docs/screenshots/buy-nvidia-confirm-390-top.png" width="220"> | <img src="docs/screenshots/home-buy-confirm-1440-top.png" width="520"> |
| Buy success | | <img src="docs/screenshots/success-buy.png" width="520"> |
| Sell success | | <img src="docs/screenshots/success-sell.png" width="520"> |
| Activity | <img src="docs/screenshots/activity-390-top.png" width="220"> | <img src="docs/screenshots/activity-1440-top.png" width="520"> |

The screenshots show a real mainnet wallet in the development-only read-only view, which is why the confirm button says
it can't sign. The Activity entries are real $0.50 buys and sells. The success screens are from real
trades on that wallet, signed with its Privy embedded wallet.

## How we use CoinGecko

CoinGecko is the data layer for every price, chart and naira value. All calls are server-side (the key never reaches
the browser), with per-endpoint caching in `src/lib/coingecko/client.ts`.

| Endpoint | What it powers | File |
|---|---|---|
| `/simple/price` (`vs_currencies=usd,ngn`) | Live USD **and NGN** prices on Explore, Home and asset pages; SOL price for showing fees in dollars | `src/lib/coingecko/prices.ts` → `src/lib/assets/quotes.ts`, `src/lib/trade/service.ts` |
| `/coins/markets` | Market cap, 24h volume, 24h high/low on the asset page | `src/lib/coingecko/markets.ts` → `src/lib/assets/detail.ts` |
| `/coins/{id}` | Description and the Solana mint (checked against our registry) | `src/lib/coingecko/coins.ts` → `src/lib/assets/detail.ts` |
| `/coins/{id}/market_chart` | Asset price charts (1D to All) and the 7-day portfolio chart on Home | `src/lib/coingecko/charts.ts` → `src/app/api/assets/[id]/chart/route.ts` |
| **`/rwas/{id}/tickers`** | **Fair price check:** the xStock price compared with the volume-weighted price of the same stock from *other* issuers | `src/lib/coingecko/rwa.ts` → `src/lib/fairprice/service.ts` |
| `/rwas/issuers/{id}` | Lists xStocks' own tokens so they're left out of the fair price reference | `src/lib/fairprice/service.ts` |
| `/rwas/markets` | Fallback fair price reference (all-issuer RWA price) when per-issuer tickers are thin | `src/lib/fairprice/service.ts` |
| `/rwas/issuers/list` | Issuer name and backing shown on the asset page | `src/lib/assets/detail.ts` |
| **`/onchain/networks/solana/tokens/{mint}/pools`** | **Liquidity on Solana** (Deep / Okay / Thin) from real DEX pools for each token | `src/lib/coingecko/onchain.ts` → `src/lib/assets/detail.ts` |

## How we use Solana

- **Self-custodial embedded wallets (Privy).** Users log in with email or Google, and a Solana wallet is created for
  them that only they can sign with. They can also connect Phantom or Solflare. Trades are signed in the browser; the
  server never holds keys. See `src/components/auth/PrivySession.tsx`.
- **Token-2022 balances with dividend multipliers.** xStocks are Token-2022 tokens with a scaled-UI-amount extension:
  dividends raise a multiplier instead of minting tokens. We read SPL and Token-2022 accounts over JSON-RPC and apply
  the current (or scheduled) multiplier, so share counts match what the issuer reports. See `src/lib/solana/balances.ts`.
- **Jupiter swaps.** `GET /order` quotes and builds the transaction for the user's wallet; the user signs; we forward
  it to `POST /execute`, which lands and confirms it. Slippage, expiry, congestion and low-balance failures are mapped
  to plain-language messages. If Jupiter returns a gasless order (it pays the fees), the app shows "No SOL needed for
  this trade"; otherwise the wallet needs a little SOL. See `src/lib/jupiter/client.ts` and `src/lib/trade/`.
- **Real rent handling.** The first buy of an xStock creates a 179-byte Token-2022 account. We measured its rent on
  mainnet (0.00156 SOL, more than Jupiter's 165-byte estimate) and check the wallet can cover fee + rent while staying
  rent-exempt, before the user signs. See `src/lib/trade/config.ts` and `amounts.ts`.
- **Activity read from the chain.** History comes from the wallet's own transactions (Helius
  `getTransactionsForAddress`), parsed from token balance changes into "Bought 0.0034 Nvidia for $0.50", with a Solscan
  link for each. Nothing is stored on our side. See `src/lib/solana/activity.ts`.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (PWA)"]
    UI[Next.js pages]
    Privy[Privy embedded wallet]
  end
  subgraph Server["Next.js server (Vercel)"]
    API["/api routes<br/>rate-limited, typed errors"]
    CG[CoinGecko client + cache]
    FP[Fair price check]
    TR[Trade service]
    SOL[Solana reader]
  end
  UI -- fetch --> API
  UI -- sign transaction --> Privy
  API --> CG --> CoinGecko[(CoinGecko API)]
  API --> FP --> CG
  API --> TR -- "/order, /execute" --> Jupiter[(Jupiter Swap API)]
  API --> SOL -- JSON-RPC --> Helius[(Solana RPC · Helius)]
  Jupiter -- lands tx --> Chain[(Solana mainnet)]
  Helius --- Chain
```

Keys (CoinGecko, Helius RPC, Jupiter) live only on the server; the browser talks to our API and Privy.

## Setup

Needs Node 22+.

```bash
npm install
cp .env.example .env.local   # fill in the keys; every variable is commented
npm run dev                  # http://localhost:3000
npm test                     # Vitest, network mocked (no keys needed)
npm run lint && npm run typecheck && npm run build
```

The app starts without keys: data routes return `503 config_error` and login is disabled until they're set. In
development, `?viewAddress=<address>` shows any public wallet read-only (compiled out of production builds).
Deploying: [`docs/DEPLOY.md`](docs/DEPLOY.md).

| Script | What it does |
|---|---|
| `npx tsx scripts/screenshot.ts [baseUrl] [outDir] [--fill=0.5] [--click=Name] [paths...]` | Screenshots at 390px and 1440px with the installed Chrome |
| `npx tsx scripts/verify-registry.ts` | Checks each asset's CoinGecko ID, Solana mint and live price |
| `npx tsx scripts/make-icons.ts` | Regenerates the PWA icons from the logo mark |

## Limitations and what's next

- **Not launched publicly.** owó needs **KYC and a legal review** (Nigerian SEC rules on foreign securities, the
  issuers' eligibility terms for tokenized stocks) before it's offered to the public.
- **Naira on-ramp:** today users fund with USDC on Solana. Next: a naira on-ramp partner so users can pay with a bank
  transfer.
- **Self-custodial auto-invest:** a weekly buy using Privy's server-side signing permissions, limited to a weekly
  amount the user approves. Jupiter's recurring products don't fit yet: Recurring V1 doesn't support Token-2022
  (xStocks) and the newer DCA product holds funds in a custodial vault.
- **Withdraw** to a bank or another wallet is marked "Soon".
- Beta trade limits are $0.50 to $500. Users need a little SOL for network fees.
  Jupiter documents automatic gasless orders, but in our tests none of our orders came back gasless, so we don't
  promise it.
- Rate limits are in memory per server instance; they'd move to a shared store at scale.
- The NYSE holiday calendar covers 2026–2027 and needs a yearly update.

## Attribution

Prices and market data by [CoinGecko](https://www.coingecko.com). Charts by
[TradingView Lightweight Charts™](https://www.tradingview.com/) (Apache-2.0; the notice is shown under every chart).
Swaps routed through [Jupiter](https://jup.ag). Wallets by [Privy](https://privy.io).

# owó

**Hold dollars and tokenized US stocks in your own wallet. owó can't move them.** Tokens (xStocks) that track US stocks,
ETFs and gold (Apple, Nvidia, the S&P 500 and more; 28 assets at the last snapshot, dollars included) from $0.50,
priced in naira and dollars, held in your own Solana wallet. You own the token, not the share.

**Live app (beta):** https://owo-flame.vercel.app · **Demo video:** _[link coming soon]_

## Problem and solution

Many Nigerians want dollar assets to protect savings from naira inflation. Most investing apps are **custodial**: the
company holds your assets, so your access depends on it and on its regulators.

owó gives every user a **self-custodial Solana wallet** (email or Google login, no seed phrase) and lets them buy
tokenized US stocks (xStocks), ETFs and gold with USDC through Jupiter. Each asset page includes a **fair price check**:
the xStock's price compared against the same stock from other issuers, so users can spot a bad price. When there's nothing to compare with, it says so.
Everything is real: mainnet, live CoinGecko data, real swaps and on-chain history.

## Screenshots

| | Mobile | Desktop |
|---|---|---|
| Welcome | <img src="docs/screenshots/welcome-390-top.png" width="220"> | <img src="docs/screenshots/welcome-1440-top.png" width="520"> |
| Home | <img src="docs/screenshots/home-390-top.png" width="220"> | <img src="docs/screenshots/home-1440-top.png" width="520"> |
| Explore | <img src="docs/screenshots/explore-390-top.png" width="220"> | <img src="docs/screenshots/explore-1440-top.png" width="520"> |
| Search | <img src="docs/screenshots/explore-search-390-top.png" width="220"> | <img src="docs/screenshots/explore-search-1440-top.png" width="520"> |
| Asset + fair price check | <img src="docs/screenshots/asset-nvidia-390-top.png" width="220"> | <img src="docs/screenshots/asset-nvidia-1440-top.png" width="520"> |
| Buy | <img src="docs/screenshots/buy-nvidia-390-top.png" width="220"> | <img src="docs/screenshots/buy-nvidia-1440-top.png" width="520"> |
| Buy success | | <img src="docs/screenshots/success-buy.png" width="520"> |
| Sell success | | <img src="docs/screenshots/success-sell.png" width="520"> |
| Activity | <img src="docs/screenshots/activity-390-top.png" width="220"> | <img src="docs/screenshots/activity-1440-top.png" width="520"> |

The screenshots show a real mainnet wallet in the development-only read-only view, which is why the Buy screen notes
that signing is off. The Activity entries are real $0.50 buys and sells. The success screens are from real
trades on that wallet, signed with its Privy embedded wallet, and predate the current design.

## How we use CoinGecko

CoinGecko is the data layer for every price, chart and naira value. All calls are server-side (the key never reaches
the browser), with per-endpoint caching in `src/lib/coingecko/client.ts`.

| Endpoint | What it powers | File |
|---|---|---|
| `/simple/price` (`vs_currencies=usd,ngn`) | Live USD **and NGN** prices on Explore, Home and asset pages; SOL price for showing fees in dollars | `src/lib/coingecko/prices.ts` → `src/lib/assets/quotes.ts`, `src/lib/trade/service.ts` |
| **`/coins/markets?category=xstocks-ecosystem`** | **The asset catalogue:** every xStock CoinGecko tracks, with name, ticker, logo and 24h volume (Popular sort) | `src/lib/assets/catalog.ts` |
| `/coins/list?include_platform=true` | Each xStock's Solana mint, in one call | `src/lib/assets/catalog.ts` |
| `/rwas/list` | Matches each xStock to its underlying (ticker, stock or ETF, name) | `src/lib/assets/catalog.ts` |
| `/coins/markets` (by id) | Market cap, 24h volume, 24h high/low on the asset page | `src/lib/coingecko/markets.ts` → `src/lib/assets/detail.ts` |
| `/coins/{id}` | Categories (pre-IPO products are never listed) and description; the curated mints were checked against it | `src/lib/coingecko/coins.ts` → `src/lib/assets/catalog.ts`, `detail.ts` |
| `/coins/{id}/market_chart` | Asset price charts (1D to All) and the 7-day portfolio chart on Home | `src/lib/coingecko/charts.ts` → `src/app/api/assets/[id]/chart/route.ts` |
| **`/rwas/{id}/tickers`** | **Fair price check:** the xStock price compared with the volume-weighted price of the same stock from *other* issuers | `src/lib/coingecko/rwa.ts` → `src/lib/fairprice/service.ts` |
| `/rwas/issuers/{id}` | Lists xStocks' own tokens so they're left out of the fair price reference | `src/lib/fairprice/service.ts` |
| `/rwas/markets` | Fallback fair price reference (all-issuer RWA price) when per-issuer tickers are thin | `src/lib/fairprice/service.ts` |
| `/rwas/issuers/list` | Issuer name and backing shown on the asset page | `src/lib/assets/detail.ts` |
| **`/onchain/networks/solana/tokens/{mint}/pools`** | **Liquidity on Solana** (Deep / Okay / Thin) from real DEX pools for each token, and the **listing gate**: under $50k, an asset isn't listed or buyable | `src/lib/coingecko/onchain.ts` → `src/lib/assets/catalog.ts`, `detail.ts` |

### Asset catalogue

The 11 hand-checked assets in `src/lib/assets/registry.ts` are featured first. The rest of CoinGecko's xStocks
category is added automatically when it passes every rule:

- it has a Solana mint, and its underlying trades on a US exchange (US-listed ADRs count);
- it has at least **$50k of liquidity** on Solana (top 5 pools); $50k to $100k is labelled **Thin**;
- it isn't a **leveraged or inverse** product (caught by name: 2x, 3x, -1x, Ultra, Bull, Bear), a **pre-IPO** product
  (CoinGecko category) or excluded in the override list (TQQQ; Vida Global, whose company details we couldn't verify).

Assets that fail the liquidity or exclusion rules stay known: if you hold one, it still shows on Home and you can sell
it, but not buy more. At the last snapshot (3 Dec 2026): 132 coins in the category, 106 with a Solana mint, **28
listed**. The catalogue refreshes hourly in the background; a cold server serves the snapshot committed in
`src/lib/assets/catalog-snapshot.json` and never waits for CoinGecko. Fair price for added assets compares only
against **other issuers'** tokens; with none, the card says "No independent price reference for this stock".

## How we use Solana

- **Self-custodial embedded wallets (Privy).** Users log in with email or Google, and a Solana wallet is created for
  them that only their login can sign with (Privy splits the key between its secure enclave and its login service). They can also connect Phantom or Solflare. Trades are signed in the browser; the
  server never holds keys. See `src/components/auth/PrivySession.tsx`.
- **Token-2022 balances with dividend multipliers.** xStocks are Token-2022 tokens with a scaled-UI-amount extension:
  dividends raise a multiplier instead of minting tokens. We read SPL and Token-2022 accounts over JSON-RPC and apply
  the current (or scheduled) multiplier, so share counts match what the issuer reports. See `src/lib/solana/balances.ts`.
- **Jupiter swaps.** `GET /order` quotes and builds the transaction for the user's wallet; the user signs; we forward
  it to `POST /execute`, which lands and confirms it. Slippage, expiry, congestion and low-balance failures are mapped
  to plain-language messages. The wallet needs a little SOL for fees; we advise 0.01, because under that
  Jupiter can refuse a first buy of an asset. See `src/lib/jupiter/client.ts` and `src/lib/trade/`.
- **Real rent handling.** The first buy of an xStock creates a 179-byte Token-2022 account. We measured its rent on
  mainnet (0.00156 SOL, more than Jupiter's 165-byte estimate) and check the wallet can cover fee + rent while staying
  rent-exempt, before the user signs. See `src/lib/trade/config.ts` and `amounts.ts`.
- **Activity read from the chain.** History comes from the wallet's own transactions (Helius
  `getTransactionsForAddress`), parsed from token balance changes into "Bought 0.0034 Nvidia for $0.50", with a Solscan
  link for each. No trade history is stored on our side. See `src/lib/solana/activity.ts`.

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
| `npx tsx scripts/screenshot.ts [baseUrl] [outDir] [--fill=0.5] [--search=text] [--click=Name] [paths...]` | Screenshots at 390px and 1440px with the installed Chrome |
| `npx tsx scripts/verify-registry.ts` | Checks each asset's CoinGecko ID, Solana mint and live price |
| `npx tsx scripts/make-icons.ts` | Regenerates the PWA icons from the logo mark |
| `npx tsx --env-file=.env.local scripts/snapshot-catalog.ts` | Rebuilds the committed catalogue snapshot (run after changing the overrides) |

## Limitations and what's next

- **xStocks' issuer doesn't serve Nigeria.** Backed lists Nigeria among its
  [non-serviceable countries](https://assets.backed.fi/legal-documentation/restricted-countries) (checked 8 Dec 2026).
  owó trades on the open market through Jupiter, not with Backed. This needs a lawyer's answer before a public launch.
- **Beta, not a public launch.** owó needs **KYC and a legal review** (Nigerian SEC rules on foreign securities, the
  issuers' eligibility terms for tokenized stocks) before it's offered to the public.
- **Issuer control:** the issuers of USDC (Circle) and xStocks can freeze their tokens at the issuer level; owó itself
  has no such power and can't freeze or move your money.
- **Naira on-ramp (Fonbnk):** naira bank-transfer on-ramp, built for Fonbnk's sandbox behind `FONBNK_MODE`
  (off | sandbox | live, default off), live after KYB. Its signed link (USDC on Solana to the user's own wallet) is
  unit-tested; an end-to-end sandbox run needs sandbox credentials from Fonbnk's dashboard. Until then, Add money
  explains how to get USDC (Quidax, Busha, P2P, card via MoonPay, or someone sends it).
- **Payday** (Add money → Get paid by link, and Profile; behind the `payday_enabled` flag): payment links paid in USDC
  straight to the user's wallet, and a split the user confirms each time. Links show the first name, amount,
  description and wallet address to anyone who has them.
- **Legal pages** (`/privacy`, `/terms`, `/risks`) are drafts, not reviewed by a lawyer. A one-time "I understand the
  risks" box comes before the first buy, Earn deposit or payment link. It's checked in the app, not by the trade routes.
- **Self-custodial auto-invest:** a weekly buy using Privy's server-side signing permissions, limited to a weekly
  amount the user approves. Jupiter's recurring products don't fit yet: Recurring V1 doesn't support Token-2022
  (xStocks) and the newer DCA product holds funds in a custodial vault.
- **Withdraw** sends USDC on Solana to another address (an exchange deposit address, to cash out to naira there).
  Withdrawing straight to a Nigerian bank isn't built. Hand test: [docs/WITHDRAW-HAND-TEST.md](docs/WITHDRAW-HAND-TEST.md).
- **Earn** deposits USDC into Jupiter Lend Earn (beta API) from Home, with the live rate (Jupiter's APR) and earnings
  from Jupiter's API. The position is jlUSDC in the user's own wallet, counted in Total value (an "Earning" share of
  Where your money is). Withdrawals above what Jupiter can pay out at the moment are stopped with a plain message.
  Hand test: [docs/EARN-HAND-TEST.md](docs/EARN-HAND-TEST.md).
- **Dividends:** each xStock shows dividends reinvested since its token launched (from the Token-2022 multiplier) and
  the user's own, counted from their first visible buy where the chain proves it, otherwise from when that device first
  saw the holding (the chain keeps only the latest multiplier change). The per-user record lives in the browser.
- **owó Weekly** (Home → Your week): a 5-slide recap of the past 7 days (or since joining) from real prices, the
  naira rate and Activity, with a 1080×1920 share card (`/api/weekly/card`, next/og) that shows percentages only. The
  portfolio % uses today's holdings over the week (not a return); Earn interest for the week is an APR estimate,
  because Jupiter only reports total earnings.
- **Alerts** (Profile, and "Notify me at…" on asset pages): web push for a price above/below, $1 in naira above/below,
  or an Earn-rate move. A Vercel Schedule (`vercel.json`, beta) calls `/api/alerts/check` about every 30 minutes;
  on the Hobby plan schedules run at most every 15 minutes, 5,000 runs a month, so 30 minutes uses about 1,440.
  Alerts and subscriptions live in the same Upstash Redis as "Notify me" (two hashes: about two commands per run).
  Needs `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `CRON_SECRET` in Vercel; without them the UI says
  alerts aren't set up. On iPhone, push works only from the installed Home Screen app (iOS 16.4+).
- **Languages:** an English / Yoruba / Pidgin / Hausa toggle for Welcome, Home, Explore and Buy/Sell, with financial
  terms reviewed by a native speaker.
- **Gas paid in USDC: proven on devnet and in mainnet simulations; not live on mainnet.** owó's fee wallet pays the
  SOL network fee and any new account's rent. The user repays it in USDC inside the same transaction: fee and rent at
  the SOL price + 10%, at least $0.01, shown as "Network fee $0.01, paid in USDC" and "+$0.09 one-time account setup".

  Before the fee wallet signs, the server checks:
  - the transaction is exactly the one it built, for that type and quote (HMAC);
  - the fee wallet appears only as fee payer or rent payer, including in addresses loaded from lookup tables, which
    are read from the chain;
  - there is exactly one USDC repayment to the fee wallet;
  - only that transaction type's programs are called;
  - the wallet has made at most 30 sponsored sends this hour (Upstash);
  - a fresh simulation shows the fee wallet losing no more than quoted and at most 0.005 SOL, and the user's SOL not
    going up, which blocks the rent-refund drain we measured.

  Every check is unit-tested. Once a transaction is signed, it's never resent automatically. A push alert fires when the
  fee wallet drops under 0.02 SOL.

  What's proven:
  - **USDC transfer, on devnet (Privy wallet, real send):**
    [devnet transaction](https://explorer.solana.com/tx/5GJH54S8hw4WuE845VCVAoYgkJJ5y4v2YojvirxJCz9wMBMWrdQnBDGQm7eAgh25TKwxzpZSMbzuhKnqgJurB5W4?cluster=devnet).
    The fee wallet was the fee payer and paid 10,171 lamports. The user held 0 SOL before and after. $0.01 USDC was
    sent and $0.01 was repaid. A transfer that opens a new account hasn't been sent on-chain.
  - **xStock buys, mainnet simulations only:** on 6 Dec 2026, built through Jupiter's `/build` and simulated with a
    funded stand-in payer, never sent. All checks passed, the payer lost exactly the quoted lamports, and the buyer's SOL
    didn't change:

    | Buy | Size | Fee wallet paid | Repaid |
    |---|---|---|---|
    | AAPLx $1 | 785 bytes | 19,273 lamports | $0.01 |
    | NVDAx $1 | 776 bytes | 17,456 lamports | $0.01 |
    | TSLAx $1, new account | 776 bytes | 1,578,727 lamports | $0.11 |

    Sent through our own RPC, not Jupiter's `/submit`, which needs a 0.001 SOL tip from the payer in every
    transaction.

  Not sponsored, on purpose:
  - **Sells.** In our tests, sells routed through Manifest put the fee wallet inside Jupiter's swap instruction. Once
    the fee wallet signs, that instruction could spend its SOL, so the check refuses them before the user signs. Other
    sells had no `/build` route at all. Sells keep the normal user-pays-SOL Sell.
  - **Earn:** the checks are unit-tested only, because Jupiter Lend isn't on devnet.

  Not live:
  - **Mainnet:** pending a reserve of about 0.05 SOL in the fee wallet and a mainnet hand test.
  - **Where it can run:** only the dev-only `/sponsor-test` page runs it (`SPONSOR_NETWORK`, plus `SPONSOR_SWAPS=on`
    for swaps; both are off by default). Production builds always turn sponsoring off.
  - **The app itself:** Withdraw, Earn, Buy and Sell still have users pay SOL, and Buy and Sell use `/order` +
    `/execute`.
- Beta trade limits are $0.50 to $500. Until sponsoring reaches mainnet, users need a little SOL for network fees.
  Jupiter's automatic gasless mode isn't used: the one order we saw take it (auto slippage, $1) carried a 9.3% fee.
- Rate limits are in memory per server instance; they'd move to a shared store at scale.
- The NYSE holiday calendar covers 2026–2027 and needs a yearly update.

## Attribution

Price data: Powered by [CoinGecko](https://www.coingecko.com). Charts by
[TradingView Lightweight Charts™](https://www.tradingview.com/) (Apache-2.0; the notice is shown under every chart).
Swaps routed through [Jupiter](https://jup.ag). Wallets by [Privy](https://privy.io).
Wallet connections use Reown software: Portions © 2025 Reown, Inc. All Rights Reserved (licences in `public/licenses/`).
Font: Geist (SIL OFL 1.1). Company, fund and token names and logos belong to their owners; showing them doesn't imply
they endorse owó.

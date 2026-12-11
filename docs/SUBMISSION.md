# Superteam Earn submission: Long Tail Consumer Apps

## One-line description

owó lets Nigerians invest in tokens that track US stocks, using USDC, with their holdings shown in naira, from their own Solana wallet.

## Project description

Many Nigerians want dollar assets to protect their savings from naira inflation, but most investing apps hold those assets for them.
With owó, you buy tokens (xStocks) that track Apple, Nvidia, the S&P 500, gold and more, from about $1, using USDC.
Sign in with email or Google and you get a Solana wallet only you control, with no seed phrase to manage.
Holdings and the price per share show in naira and dollars, and a fair price check compares each stock token with other issuers' tokens, or says when it can't.
You can also earn on idle USDC through Jupiter Lend, set price alerts, see a weekly recap and withdraw USDC to any Solana address.
It's a working beta on mainnet with real swaps. A public launch still needs KYC and a legal review, including the xStocks issuer's restriction on Nigeria.

## How CoinGecko API is used

CoinGecko supplies owó's market prices, charts and naira values. Its data also drives which tokens we list. All calls are server-side and cached.

- `/simple/price`: live USD and NGN prices, including the naira line under each price on Explore, Buy/Sell and the landing page.
- `/coins/markets?category=xstocks-ecosystem`: the asset catalogue, with names and volume, and the `image` logo shown for every asset across the app.
- `/coins/{id}/market_chart`: asset charts and the 7-day portfolio chart.
- `/rwas/{id}/tickers`: the fair price check, against the same stock from other issuers.
- `/onchain/networks/solana/tokens/{mint}/pools`: liquidity labels and the listing rule. Tokens with under $50k of liquidity can't be bought.

## How Solana is used

- **Wallets:** Privy creates a self-custodial Solana wallet at login, or users connect Phantom or Solflare. Users sign their own trades; our server never holds their keys.
- **Trades:** real mainnet swaps between USDC and xStocks through Jupiter. Buy or sell a typed dollar amount ($0.50 to $500 per trade in the beta), or sell 25%, 50%, 75% or all; a sell within 1% of the whole holding sells it all, so no dust is left.
- **Balances:** xStocks are Token-2022 tokens. We read their on-chain multiplier, so reinvested dividends show up in share counts.
- **Activity:** history is read from the wallet's own transactions, each with a Solscan link.

## Links

- Live app (beta): https://owo-flame.vercel.app
- Code: https://github.com/Muha-law/Owo
- README: https://github.com/Muha-law/Owo#readme
- Demo video: _add link before submitting_

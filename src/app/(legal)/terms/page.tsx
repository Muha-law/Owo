import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/legal/LegalLinks";
import { OPERATOR } from "@/lib/legal";
import { TRADE_LIMITS } from "@/lib/trade/config";

export const metadata: Metadata = { title: "Terms", description: "The terms for using owó." };

export default function TermsPage() {
  return (
    <>
      <h1>Terms</h1>
      <p>
        By using owó you accept these terms and the <Link href="/risks">Risks</Link>. If you don&apos;t, please don&apos;t use it. The operator is {OPERATOR}.
      </p>

      <h2>What owó is</h2>
      <ul>
        <li>owó is software: a non-custodial interface to your own Solana wallet and to other companies&apos; services.</li>
        <li>owó is not a broker, bank, exchange, adviser or custodian. It never holds your money and gives no investment, legal or tax advice.</li>
        <li>Swaps run through Jupiter, Earn through Jupiter Lend, and wallets through Privy. Their own terms apply too.</li>
        <li>Tokens come from their issuers, such as Circle (USDC) and Backed (xStocks). owó doesn&apos;t issue, back or redeem them.</li>
      </ul>

      <h2>Who can use it</h2>
      <ul>
        <li>You must be 18 or over.</li>
        <li>owó isn&apos;t for US persons or anyone in the United States.</li>
        <li>You must be allowed to use it, and to hold these tokens, where you live. Sanctioned people and places are excluded.</li>
        <li>
          Backed, the company behind xStocks, says it <a href="https://assets.backed.fi/legal-documentation/restricted-countries">doesn&apos;t serve residents of Nigeria</a>. Read{" "}
          <Link href="/risks">Risks</Link> before you buy one.
        </li>
      </ul>

      <h2>No reversals</h2>
      <p>
        You confirm every transaction, and once it&apos;s on Solana nobody at owó can cancel, reverse or refund it. Check the amount and address first. Payments through payment links are final
        too: refunds and disputes are between you and the other person.
      </p>

      <h2>Beta limits and fees</h2>
      <ul>
        <li>
          owó is a beta. Each buy is limited to between ${TRADE_LIMITS.minUsd.toFixed(2)} and ${TRADE_LIMITS.maxUsd}. Features can break, change or stop without notice.
        </li>
        <li>owó charges no fee of its own during the beta. Solana&apos;s network fees and Jupiter&apos;s fee (included in the price you&apos;re shown) still apply.</li>
      </ul>

      <h2>Fair use</h2>
      <p>Don&apos;t use owó to break the law, launder money, deceive people, or attack or overload the service.</p>

      <h2>No warranty</h2>
      <p>
        owó is provided as it is, with no promise that it will be available, accurate or free of errors. As far as the law allows, owó isn&apos;t responsible for losses from using it,
        including market losses, failed or delayed transactions, wrong prices, or problems at the companies and networks it connects to. Nothing here removes rights the law says you keep.
      </p>

      <h2>Data, names and licences</h2>
      <ul>
        <li>
          Price data is powered by <a href="https://www.coingecko.com">CoinGecko</a>. The CoinGecko API and its data belong to CoinGecko. It&apos;s not investment advice, and CoinGecko isn&apos;t
          liable to you for it.
        </li>
        <li>Company, fund and token names and logos belong to their owners. Showing them doesn&apos;t mean those companies work with or approve of owó. Token logos come from CoinGecko.</li>
        <li>
          Charts use <a href="https://www.tradingview.com/">TradingView</a> Lightweight Charts™ (Apache 2.0). Text is set in Geist (SIL Open Font License 1.1).
        </li>
        <li>
          Wallet connections use Reown software: Portions © 2025 Reown, Inc. All Rights Reserved (<a href="/licenses/reown-appkit.txt">AppKit licence</a>,{" "}
          <a href="/licenses/reown-walletconnect.txt">WalletConnect licence</a>).
        </li>
      </ul>

      <h2>Changes and law</h2>
      <p>If these terms change in a way that matters, owó asks you to accept them again. Governing law and how disputes are settled: <strong>[to be completed with a lawyer]</strong>.</p>

      <p>
        Contact: <Contact />
      </p>
    </>
  );
}

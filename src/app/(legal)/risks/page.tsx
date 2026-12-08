import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/legal/LegalLinks";

export const metadata: Metadata = { title: "Risks", description: "What can go wrong when you hold dollars and tokenized stocks with owó." };

export default function RisksPage() {
  return (
    <>
      <h1>Risks</h1>
      <p>
        <strong>You can lose some or all of your money.</strong> Only use money you can afford to lose. Nothing in owó is investment advice: prices, charts, the fair price check and
        recaps are information, not a recommendation to buy or sell.
      </p>

      <h2>The issuer says it doesn&apos;t serve Nigeria</h2>
      <p>
        Backed, the company behind xStocks, lists Nigeria among the countries whose residents it <a href="https://assets.backed.fi/legal-documentation/restricted-countries">does not serve</a>.
        In owó you trade xStocks with other people on Solana through Jupiter, not with Backed. If you live in Nigeria, don&apos;t count on Backed to redeem your tokens or help you: getting
        out depends on someone else buying them. The rules, or how they&apos;re applied, can change.
      </p>

      <h2>Market loss</h2>
      <p>
        Stocks, funds and gold go down as well as up. Their price is in dollars, so a stronger naira also lowers what they&apos;re worth to you in naira.
      </p>

      <h2>You own a token, not the share</h2>
      <ul>
        <li>An xStock is a certificate that tracks a stock or fund. You&apos;re not a shareholder: you get no vote and no claim on the company.</li>
        <li>Dividends aren&apos;t paid to you in cash. The issuer can reinvest them into the token, after any fees and taxes.</li>
        <li>The issuer says each token is backed 1:1 by the real asset. owó can&apos;t check that. If the issuer or its custodian fails, you could lose money.</li>
      </ul>

      <h2>Issuers can freeze tokens</h2>
      <ul>
        <li>Circle, which issues USDC, can freeze USDC in any wallet.</li>
        <li>The xStocks in owó&apos;s featured list are built so their issuer can freeze them, pause them, and move or destroy them in any wallet.</li>
        <li>USDC is meant to be worth $1, but that isn&apos;t guaranteed.</li>
      </ul>
      <p>owó has none of these powers, and can&apos;t undo it if an issuer uses them.</p>

      <h2>Prices when markets are closed</h2>
      <p>
        US stock markets close at night, at weekends and on holidays. The tokens keep trading, so their price can drift away from the real stock and jump when the market opens. There can
        also be fewer buyers and sellers, which means worse prices.
      </p>
      <p>
        The fair price check compares a token with the same stock from other issuers. Sometimes there&apos;s nothing to compare with, and the prices it uses can be late or wrong. It can&apos;t
        promise you a good price.
      </p>

      <h2>Earn</h2>
      <ul>
        <li>Earn lends your USDC through Jupiter Lend. Your wallet holds a receipt token (jlUSDC), not the USDC itself.</li>
        <li>A bug or attack in Jupiter Lend&apos;s smart contracts, or borrowers&apos; loans going bad, could lose some or all of it. It isn&apos;t a bank deposit and isn&apos;t insured.</li>
        <li>The rate changes all the time. Jupiter limits how much can be withdrawn at once, so you may have to wait.</li>
      </ul>

      <h2>Network fees and SOL</h2>
      <ul>
        <li>Solana charges a network fee in SOL for every trade, deposit and withdrawal. It&apos;s usually less than a cent, but can rise.</li>
        <li>
          The first buy of each new asset costs more, because it opens an account for that token (about 0.0016 SOL). With less than 0.01 SOL in your wallet, a first buy can be refused.
        </li>
        <li>A trade that fails can still cost the network fee.</li>
      </ul>

      <h2>Your wallet and login</h2>
      <ul>
        <li>Transfers can&apos;t be reversed. Money sent to a wrong address or network can be gone for good.</li>
        <li>Anyone who gets into your email or Google account, or your exported private key, can take your money.</li>
        <li>If you lose access to your login and never exported your key, you could lose access to your wallet. It also depends on Privy, the company that provides it.</li>
      </ul>

      <h2>Law and tax</h2>
      <p>Rules on crypto and foreign securities in Nigeria can change and could limit what you can do. You&apos;re responsible for your own taxes.</p>

      <p>
        See also the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy</Link>. Questions: <Contact />
      </p>
    </>
  );
}

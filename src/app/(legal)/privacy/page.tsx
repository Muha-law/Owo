import type { Metadata } from "next";
import { Contact } from "@/components/legal/LegalLinks";
import { OPERATOR } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy", description: "What data owó keeps, why, who handles it and your rights." };

// Keep in step with what the code stores: Upstash keys in src/lib/{interest,alerts,consent,payday,stats}/store.ts, and localStorage.
const STORED: { what: string; why: string; kept: string }[] = [
  { what: "Your “I understand the risks” acceptance: your user ID, the version and the time", why: "To show you accepted, and not ask again", kept: "Until you ask us to delete it" },
  { what: "Alerts you set: your user ID, the asset or rate, and the level", why: "To send the alert you asked for", kept: "Until the alert fires or you delete it" },
  { what: "Push notifications, if you turn them on: your user ID and your browser's push address and keys", why: "To reach that device", kept: "Until you turn them off or the browser cancels them" },
  { what: "“Notify me” for upcoming stocks: your user ID and the stock", why: "To know who wants to hear about it", kept: "Until you ask us to delete it" },
  {
    what: "Payment links you make: your user ID, wallet address, first name, amount, what it's for, the payer's name if you add one, and the payment once it lands (transaction, amount, time and naira rate)",
    why: "To show the link, spot the payment and show your history",
    kept: "Until you ask us to delete it",
  },
  { what: "Your split: your user ID, your percentages, and what ran for each payment", why: "To apply your split, and never run a part twice", kept: "Until you ask us to delete it" },
  {
    what: "Product numbers: totals such as how many buys happened, plus scrambled codes (one-way hashes) made from your user ID and wallet address",
    why: "To count each person once",
    kept: "Daily numbers and daily active counts: 40 days. Totals and the sign-up and first-deposit codes: no end date",
  },
];

const PROCESSORS: [string, string][] = [
  ["Privy", "login and wallets: your email or Google account details, wallet addresses and login sessions"],
  ["Upstash", "our database: everything in “What we store”"],
  ["Vercel", "hosting, server logs and page-visit counts: your IP address, browser details and the addresses you request, which can include your wallet address"],
  ["Helius", "reading and sending Solana transactions: wallet addresses and signed transactions, sent from our server"],
  ["Jupiter", "swaps and Earn: wallet addresses, amounts and signed transactions, sent from our server"],
  ["CoinGecko", "prices and logos: no data about you"],
];

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <p>
        This page says what owó knows about you and why, as the Nigeria Data Protection Act 2023 (NDPA) asks. The data controller is {OPERATOR}.
        Contact: <Contact />
      </p>
      <p>owó isn&apos;t a registered company yet. Registration will happen before any public launch.</p>
      <p>
        owó doesn&apos;t sell your data, show ads, or make automated decisions about you. It never has your private key. It&apos;s for people aged 18 and over.
      </p>

      <h2>What we store</h2>
      <ul>
        {STORED.map((s) => (
          <li key={s.what}>
            <strong>{s.what}.</strong> Why: {s.why}. Kept: {s.kept}.
          </li>
        ))}
      </ul>
      <p>
        Your user ID is a code from Privy. Your email and name are held by Privy, not in our database, except the first name you type on a payment link. The scrambled codes don&apos;t show your
        wallet, but someone who already has your address could make the same code and match it.
      </p>
      <p>
        Our server also uses your IP address in memory to limit how often a device can call us, and writes short error logs, which can include a transaction&apos;s public signature. Vercel keeps
        logs for a limited time.
      </p>

      <h2>What&apos;s public</h2>
      <ul>
        <li>Solana is public and permanent. Anyone with your wallet address can see its balance and history, and nobody can delete it.</li>
        <li>Anyone with one of your payment links can see your first name, the amount, what it&apos;s for, your wallet address and whether it&apos;s paid.</li>
      </ul>

      <h2>Our legal reasons</h2>
      <ul>
        <li>
          <strong>To provide what you asked for (contract):</strong> login, wallet, trades, Earn, payment links, splits and your terms acceptance.
        </li>
        <li>
          <strong>Your consent:</strong> push notifications, alerts and “Notify me”. Push starts only after you tap to turn it on and your browser asks you. You can turn it off in Profile.
        </li>
        <li>
          <strong>Legitimate interests:</strong> security, rate limits, error logs, product numbers and page-visit counts.
        </li>
      </ul>

      <h2>Who handles it</h2>
      <ul>
        {PROCESSORS.map(([name, what]) => (
          <li key={name}>
            <strong>{name}:</strong> {what}.
          </li>
        ))}
        <li>
          <strong>Others, when you use them:</strong> Google (Google login), Cloudflare (bot checks at login), Reown/WalletConnect (connecting some wallets), and your browser maker&apos;s push
          service, such as Google, Apple or Mozilla (notifications).
        </li>
      </ul>
      <p>
        These companies have their own privacy policies and may process your data outside Nigeria, where the law may protect it differently. The legal basis for these transfers:{" "}
        <strong>[to be confirmed with a lawyer]</strong>.
      </p>

      <h2>Cookies and browser storage</h2>
      <ul>
        <li>
          <strong>Privy, to keep you logged in:</strong> the cookies <code>privy-token</code>, <code>privy-id-token</code>, <code>privy-session</code> and sometimes{" "}
          <code>privy-refresh-token</code>, and browser storage entries starting with <code>privy:</code>.
        </li>
        <li>
          <strong>owó, in your browser&apos;s storage (no cookies):</strong> your currency choice, whether you&apos;ve seen the guide, the last day you opened the app, a starting point for your
          dividend figures, and your first name for payment links. We also save an offline page.
        </li>
        <li>
          <strong>Login services:</strong> Cloudflare, Google and WalletConnect may set their own cookies on their own sites while you log in or connect a wallet.
        </li>
        <li>
          <strong>Page-visit counts:</strong> Vercel Web Analytics uses no cookies. We remove payment link IDs and anything after the “?” from page addresses first.
        </li>
      </ul>
      <p>These are needed for the app to work, and none are for ads, so there&apos;s no cookie banner. You can clear them in your browser; you&apos;ll be logged out.</p>

      <h2>Your rights</h2>
      <p>Under the NDPA (sections 34 to 38) you can:</p>
      <ul>
        <li>ask what we hold about you and get a copy, including in a format you can take elsewhere;</li>
        <li>have it corrected or deleted, or ask us to limit how we use it;</li>
        <li>object to how we use it;</li>
        <li>withdraw consent at any time;</li>
        <li>not be subject to decisions made only by a computer that seriously affect you.</li>
      </ul>
      <p>
        Write to <Contact />. We may need to check that the account is yours. Deleting your data doesn&apos;t touch your wallet or the blockchain. Export your wallet in Profile before you ask
        for your login to be deleted.
      </p>
      <p>
        You can also complain to the Nigeria Data Protection Commission (section 46): <a href="https://ndpc.gov.ng">ndpc.gov.ng</a>, <a href="mailto:info@ndpc.gov.ng">info@ndpc.gov.ng</a>.
      </p>
    </>
  );
}

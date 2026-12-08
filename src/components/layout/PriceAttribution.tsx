import { FOOTER_LINK, LegalLinks } from "@/components/legal/LegalLinks";

/**
 * Page footer. CoinGecko's API terms (4.3) ask for "Powered by CoinGecko", at least 10pt: keep it at text-sm or larger.
 * `charts`: pages with a lightweight-charts chart must link to TradingView (the library's licence).
 */
export function PriceAttribution({ charts = false }: { charts?: boolean }) {
  return (
    <footer className="mt-10 flex flex-wrap gap-x-4 border-t border-line pt-4 text-sm text-muted">
      <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
        Price data: Powered by CoinGecko
      </a>
      {charts && (
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
          Charts by TradingView
        </a>
      )}
      <LegalLinks />
    </footer>
  );
}

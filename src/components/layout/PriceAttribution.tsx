const LINK = "inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline";

/** `charts`: pages with a lightweight-charts chart must link to TradingView (the library's licence). */
export function PriceAttribution({ charts = false }: { charts?: boolean }) {
  return (
    <footer className="mt-10 flex flex-wrap gap-x-4 border-t border-line pt-4 text-sm text-muted">
      <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer" className={LINK}>
        Prices by CoinGecko
      </a>
      {charts && (
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className={LINK}>
          Charts by TradingView
        </a>
      )}
    </footer>
  );
}

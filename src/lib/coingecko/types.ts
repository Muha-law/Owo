// Response types, written from real responses saved in tests/fixtures/.
// Only fields we read or that were present in every sample are typed; CoinGecko returns more.

/** GET /simple/price?vs_currencies=usd,ngn&include_24hr_change=true&include_last_updated_at=true */
export type SimplePriceResponse = Record<
  string,
  {
    usd?: number;
    usd_24h_change?: number;
    ngn?: number;
    ngn_24h_change?: number;
    last_updated_at?: number; // unix seconds
  }
>;

/** GET /coins/markets item */
export interface CoinMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  price_change_percentage_24h: number | null;
  last_updated: string | null;
}

/** GET /coins/{id} with localization/tickers/market_data/community_data/developer_data = false */
export interface CoinDetail extends CoinDescription {
  id: string;
  symbol: string;
  name: string;
  web_slug: string;
  asset_platform_id: string | null;
  platforms: Record<string, string>;
  detail_platforms: Record<string, { decimal_place: number | null; contract_address: string }>;
  categories: string[];
  image: { thumb: string; small: string; large: string };
  last_updated: string | null;
}

/** GET /coins/{id}/market_chart: each point is [unix ms, value] */
export interface MarketChartResponse {
  prices: [number, number][];
  market_caps: [number, number][];
  total_volumes: [number, number][];
}

export type RwaAssetType = "stock" | "commodity" | "etf";

/** GET /rwas/list item */
export interface RwaListItem {
  id: string;
  symbol: string;
  name: string;
  asset_type: RwaAssetType;
}

/** Aggregated across every issuer's token for the RWA, USD only (not the Solana token's own price). */
export interface RwaTokenizedMarketData {
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  price_change_24h: number | null;
  price_change_percentage_24h: number | null;
  last_updated: string | null;
}

/** GET /rwas/markets item */
export interface RwaMarket extends RwaListItem {
  image: string;
  tokenized_market_data: RwaTokenizedMarketData;
}

/**
 * GET /rwas/{id}. Keyless calls returned only the metadata fields; `tokens` and
 * `tokenized_market_data` are typed from the docs example and are optional because
 * we have not seen them in a real response yet.
 */
export interface RwaDetail extends RwaListItem {
  image: { thumb: string; small: string; large: string };
  web_slug: string;
  last_updated: string | null;
  tokens?: {
    id: string;
    symbol: string;
    name: string;
    platforms: Record<string, string>;
    issuer_details?: { id: string; name: string };
  }[];
  tokenized_market_data?: RwaTokenizedMarketData;
}

/**
 * Error body. `error.status` is the shape of a real 401 (error_code 10012, time-range limit,
 * tests/fixtures/error-401-time-range.json). The other two shapes are tolerated, not verified.
 */
export interface CoinGeckoErrorBody {
  error?: string | { status?: { error_code?: number; error_message?: string } };
  status?: { error_code?: number; error_message?: string };
}

/** GET /rwas/issuers/list item */
export interface RwaIssuerListItem {
  id: string;
  name: string;
}

/** GET /coins/{id}: `description` is present even with localization=false (only `en`). */
export interface CoinDescription {
  description?: { en?: string };
}

/**
 * GET /onchain/networks/{network}/tokens/{address}/pools?include=dex (JSON:API shape).
 * Numbers arrive as strings. Typed from tests/fixtures/onchain-pools-apple.json.
 */
export interface OnchainPoolsResponse {
  data: {
    id: string;
    type: "pool";
    attributes: {
      address: string;
      name: string;
      reserve_in_usd: string | null;
      volume_usd: { h24: string | null };
      base_token_price_usd: string | null;
    };
    relationships: { dex: { data: { id: string; type: "dex" } } };
  }[];
  included?: { id: string; type: string; attributes: { name: string } }[];
}

/** GET /rwas/{id}/tickers item (fields we use). One market of one issuer's token tracking the RWA. */
export interface RwaTicker {
  coin_id: string;
  market: { name: string; identifier: string };
  converted_last: { usd: number | null };
  converted_volume: { usd: number | null };
  is_anomaly: boolean;
  is_stale: boolean;
  last_traded_at: string | null;
}

export interface RwaTickersResponse {
  name: string;
  tickers: RwaTicker[];
}

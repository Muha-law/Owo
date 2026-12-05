import type { Asset } from "./registry";

/**
 * Where an xStock's issuer, Backed (Backed Assets), documents the token: assets.backed.fi/products/<slug>. The slug is
 * CoinGecko's id for 101 of 105 known xStocks; checked 2026-12-05 by loading every page and matching its title to the
 * asset's name. These four use a different slug (each also checked).
 */
const SLUG_OVERRIDES: Record<string, string> = {
  amazon: "amazon-com-xstock",
  spacex: "spacex-xstock",
  "mcdonald-s": "mcdonalds-xstock",
  "jersey-mike-s-subs": "jersey-mikes-subs-xstock",
};

// shortcut: an xStock added to CoinGecko later is assumed to follow the same slug rule; re-run the page check when the catalogue grows.
export function issuerPage(asset: Pick<Asset, "id" | "coingeckoId" | "issuerId">): string | null {
  if (asset.issuerId !== "xstocks-ecosystem") return null;
  return `https://assets.backed.fi/products/${SLUG_OVERRIDES[asset.id] ?? asset.coingeckoId}`;
}

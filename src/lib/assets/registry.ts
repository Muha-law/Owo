import { z } from "zod";

export const ASSET_KINDS = ["stock", "etf", "commodity", "cash"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/; // base58
const HEX = /^#[0-9A-F]{6}$/i;

const AssetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  ticker: z.string().min(1),
  kind: z.enum(ASSET_KINDS),
  coingeckoId: z.string().min(1),
  solanaMint: z.string().regex(SOLANA_ADDRESS),
  /** CoinGecko RWA id of the underlying, for cross-checks. Aggregated USD data, not our token. */
  rwaId: z.string().optional(),
  /** CoinGecko RWA issuer id (/rwas/issuers/list), checked by verify-registry. */
  issuerId: z.string().optional(),
  /** Fixed header subline, when the generated one (underlying · issuer · claim) would be wrong. */
  subline: z.string().optional(),
  tile: z.object({ bg: z.string().regex(HEX), fg: z.string().regex(HEX), mark: z.string().min(1).max(3) }),
});

export type Asset = z.infer<typeof AssetSchema>;

export const RegistrySchema = z.array(AssetSchema).superRefine((assets, ctx) => {
  for (const field of ["id", "coingeckoId", "solanaMint"] as const) {
    const seen = new Set<string>();
    for (const a of assets) {
      if (seen.has(a[field])) ctx.addIssue({ code: "custom", message: `Duplicate ${field}: ${a[field]}` });
      seen.add(a[field]);
    }
  }
});

const INK = "#101814";
const WHITE = "#FFFFFF";

// CoinGecko ids and Solana mints come from the API (/coins/list?include_platform=true and
// /coins/{id} platforms.solana, 2026-12-02), not from memory. Re-check with:
//   npx tsx scripts/verify-registry.ts
// Tile colours follow docs/design (Apple, Nvidia, S&P 500, Gold, USDC) and are checked for 4.5:1 contrast in tests/registry.test.ts.
const RAW: Asset[] = [
  { id: "apple", name: "Apple", ticker: "AAPLx", kind: "stock", coingeckoId: "apple-xstock", solanaMint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", rwaId: "apple", issuerId: "xstocks-ecosystem", tile: { bg: INK, fg: WHITE, mark: "A" } },
  { id: "nvidia", name: "Nvidia", ticker: "NVDAx", kind: "stock", coingeckoId: "nvidia-xstock", solanaMint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", rwaId: "nvidia", issuerId: "xstocks-ecosystem", tile: { bg: "#2B7A3D", fg: WHITE, mark: "N" } },
  { id: "tesla", name: "Tesla", ticker: "TSLAx", kind: "stock", coingeckoId: "tesla-xstock", solanaMint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", rwaId: "tesla", issuerId: "xstocks-ecosystem", tile: { bg: "#CC0000", fg: WHITE, mark: "T" } },
  { id: "microsoft", name: "Microsoft", ticker: "MSFTx", kind: "stock", coingeckoId: "microsoft-xstock", solanaMint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", rwaId: "microsoft", issuerId: "xstocks-ecosystem", tile: { bg: "#0067B8", fg: WHITE, mark: "MS" } },
  { id: "alphabet", name: "Alphabet", ticker: "GOOGLx", kind: "stock", coingeckoId: "alphabet-xstock", solanaMint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", rwaId: "alphabet-class-a", issuerId: "xstocks-ecosystem", tile: { bg: "#1A5FD0", fg: WHITE, mark: "G" } },
  { id: "amazon", name: "Amazon", ticker: "AMZNx", kind: "stock", coingeckoId: "amazon-xstock", solanaMint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", rwaId: "amazon", issuerId: "xstocks-ecosystem", tile: { bg: "#FF9900", fg: INK, mark: "a" } },
  { id: "meta", name: "Meta", ticker: "METAx", kind: "stock", coingeckoId: "meta-xstock", solanaMint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", rwaId: "meta-platforms", issuerId: "xstocks-ecosystem", tile: { bg: "#0559D6", fg: WHITE, mark: "M" } },
  { id: "sp500", name: "S&P 500", ticker: "SPYx", kind: "etf", coingeckoId: "sp500-xstock", solanaMint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", rwaId: "spdr-s-p-500-etf-trust", issuerId: "xstocks-ecosystem", tile: { bg: "#1E3A8A", fg: WHITE, mark: "S&P" } },
  { id: "nasdaq100", name: "Nasdaq 100", ticker: "QQQx", kind: "etf", coingeckoId: "nasdaq-xstock", solanaMint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", rwaId: "invesco-qqq-etf", issuerId: "xstocks-ecosystem", tile: { bg: "#00668A", fg: WHITE, mark: "100" } },
  { id: "gold", name: "Gold", ticker: "GLDx", kind: "commodity", coingeckoId: "gold-xstock", solanaMint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", rwaId: "spdr-gold-shares", issuerId: "xstocks-ecosystem", subline: "SPDR Gold ETF · tokenized by xStocks", tile: { bg: "#C9A227", fg: INK, mark: "Au" } },
  { id: "usdc", name: "US Dollar", ticker: "USDC", kind: "cash", coingeckoId: "usd-coin", solanaMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", tile: { bg: "#E6F2EC", fg: "#0B6B45", mark: "$" } },
];

export const REGISTRY: readonly Asset[] = RegistrySchema.parse(RAW);

export function findAsset(id: string): Asset | undefined {
  return REGISTRY.find((a) => a.id === id);
}

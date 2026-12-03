import { TTL } from "@/lib/coingecko/cache";
import { cgGet } from "@/lib/coingecko/client";
import { getCoinDetail } from "@/lib/coingecko/coins";
import { getCoinImages, XSTOCKS_CATEGORY } from "@/lib/coingecko/markets";
import { getTokenPools } from "@/lib/coingecko/onchain";
import { getRwaList } from "@/lib/coingecko/rwa";
import type { CoinDetail, CoinMarket, RwaListItem } from "@/lib/coingecko/types";
import { liquidityLabel, summarizePools, type LiquidityLabel } from "@/lib/liquidity/summary";
import { LIQUIDITY_THRESHOLDS_USD } from "@/lib/liquidity/thresholds";
import { toPlainText } from "@/lib/text/description";
import { DISCOVERED_OVERRIDES, REGISTRY, findAsset, type Asset } from "./registry";

/**
 * Every asset we know: the curated registry (featured, in its order) plus the rest of CoinGecko's xStocks category,
 * resolved from the API (name, ticker, kind, Solana mint, logo) and refreshed hourly. "listed" assets show on Explore
 * and can be bought; held assets that aren't listed still show on Home and can be sold.
 */
export interface CatalogEntry {
  asset: Asset;
  listed: boolean;
  liquidityUsd: number | null;
  liquidityLabel: LiquidityLabel | null;
  volume24hUsd: number | null;
  image: string | null;
}

export interface Catalog {
  entries: CatalogEntry[];
  /** Coins in the category we don't list, and why (for the report and logs). */
  filtered: { coingeckoId: string; name: string; reason: string }[];
}

/**
 * Underlyings that don't trade on a US exchange (CoinGecko's RWA data has no country field, so this is by hand).
 * US-listed ADRs (TSM, NVO, AZN, ASML) count as US. Checked 3 Dec 2026 against the xStocks category.
 */
const NON_US = new Set(["skhyx", "sheinx", "bspx", "wtcentx", "wxiaox", "wpopmtx"]);

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ETF_CATEGORY = /Exchange-Traded (Funds|Product)/i;

/** "crclx" → "CRCLx", "brk.bx" → "BRK.Bx" (xStocks' own style). */
export const formatTicker = (symbol: string) => symbol.toUpperCase().replace(/X$/, "x");

/** The underlying's RWA entry, only when exactly one has the ticker (no guessing between namesakes). */
export function matchRwa(symbol: string, rwas: readonly RwaListItem[]): RwaListItem | null {
  const underlying = symbol.toLowerCase().replace(/x$/, "");
  const hits = rwas.filter((r) => r.symbol.toLowerCase() === underlying);
  return hits.length === 1 ? hits[0] : null;
}

/**
 * A short neutral line. xStocks' CoinGecko descriptions are the issuer's pitch for the product (quoted, all about
 * xStocks), so those paragraphs go; if nothing about the company is left, a line built from CoinGecko's names.
 */
export function neutralAbout(description: string, name: string, underlying: string | null, kind: Asset["kind"]): string {
  const company = toPlainText(description)
    .split(/\n+/)
    .map((p) => p.replace(/^["“”'\s]+|["“”'\s]+$/g, ""))
    .find((p) => p && !/xstocks?|tokeni[sz]|invest|blockchain|defi/i.test(p));
  const sentence = company?.match(/^.{20,200}?[.!?](?=\s|$)/)?.[0];
  if (sentence) return sentence;
  const what = kind === "etf" ? "fund" : "stock";
  return `Tracks the price of ${name}${underlying ? ` (${underlying})` : ""} ${what}. Tokenized by xStocks on Solana.`;
}

/** `detail` (categories, description) is fetched only for listed assets; held-only ones get the neutral line. */
export function toDiscoveredAsset(
  market: CoinMarket,
  mint: string | undefined,
  detail: Pick<CoinDetail, "categories" | "description"> | null,
  rwas: readonly RwaListItem[],
  takenIds: Set<string>,
): Asset | null {
  if (!mint || !SOLANA_ADDRESS.test(mint)) return null;
  const rwa = matchRwa(market.symbol, rwas);
  const kind = rwa?.asset_type === "etf" || detail?.categories?.some((c) => ETF_CATEGORY.test(c)) ? "etf" : "stock";
  const short = market.id.replace(/-xstocks?$/, "");
  const id = takenIds.has(short) ? market.id : short;
  const fix = DISCOVERED_OVERRIDES[market.id];
  const name = fix?.name ?? (market.name.replace(/\s*xStocks?$/i, "").trim() || market.name);
  const ticker = formatTicker(market.symbol);
  const underlying = rwa ? rwa.symbol.toUpperCase() : null;
  const rwaName = rwa?.name.replace(/\s+-\s+/g, " ") ?? name;
  return {
    id,
    name,
    ticker,
    kind,
    coingeckoId: market.id,
    solanaMint: mint,
    rwaId: rwa?.id,
    issuerId: XSTOCKS_CATEGORY,
    about: fix?.about ?? neutralAbout(detail?.description?.en ?? "", rwaName, underlying, kind),
    tile: { bg: "#101814", fg: "#FFFFFF", mark: ticker.replace(/x$/, "").replace(/\W/g, "").slice(0, 3) },
  };
}

/**
 * The listing rule. Curated (featured) assets are hand-picked and always listed; discovered ones need a measured
 * liquidity at or above the floor. `liquidity` undefined = lookup failed, null = no pools.
 */
export function listing(asset: Asset, curated: boolean, liquidity: number | null | undefined): { listed: boolean; reason?: string } {
  if (curated) return { listed: true };
  if (liquidity === undefined) return { listed: false, reason: "liquidity lookup failed" };
  if (liquidity === null) return { listed: false, reason: "no Solana pools" };
  if (liquidity < LIQUIDITY_THRESHOLDS_USD.hideBelow) {
    return { listed: false, reason: `$${Math.floor(liquidity / 1000)}k Solana liquidity (under $${LIQUIDITY_THRESHOLDS_USD.hideBelow / 1000}k)` };
  }
  return { listed: true };
}

async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

async function buildCatalog(): Promise<Catalog> {
  // Mints from one /coins/list call (same platforms data as /coins/{id}), so a cold build is ~130 calls, not ~240.
  const [markets, rwas, coins] = await Promise.all([
    cgGet<CoinMarket[]>("/coins/markets", { vs_currency: "usd", category: XSTOCKS_CATEGORY, per_page: 250 }, { ttlMs: TTL.metadata }),
    getRwaList(),
    cgGet<{ id: string; platforms: Record<string, string> }[]>("/coins/list", { include_platform: true }, { ttlMs: TTL.metadata }),
  ]);
  const curatedIds = new Set(REGISTRY.map((a) => a.coingeckoId));
  const marketById = new Map(markets.map((m) => [m.id, m]));
  const mintById = new Map(coins.map((c) => [c.id, c.platforms?.solana || undefined]));
  const filtered: Catalog["filtered"] = [];

  const candidates: { market: CoinMarket; mint: string }[] = [];
  for (const m of markets) {
    if (curatedIds.has(m.id)) continue;
    const mint = mintById.get(m.id);
    if (NON_US.has(m.symbol.toLowerCase())) filtered.push({ coingeckoId: m.id, name: m.name, reason: "underlying isn't US-listed" });
    else if (!mint || !SOLANA_ADDRESS.test(mint)) filtered.push({ coingeckoId: m.id, name: m.name, reason: "no Solana mint" });
    else candidates.push({ market: m, mint });
  }

  const pools = (mint: string) => getTokenPools("solana", mint).then((p) => summarizePools(p)?.totalUsd ?? null, () => undefined);
  const [curatedLiq, candidateLiq] = await Promise.all([
    mapLimit(REGISTRY, 8, (a) => (a.kind === "cash" ? Promise.resolve(null) : pools(a.solanaMint))),
    mapLimit(candidates, 16, (c) => pools(c.mint)),
  ]);
  const verdicts = candidates.map((c, i) => listing({ kind: "stock" } as Asset, false, candidateLiq[i]));
  const details = await mapLimit(candidates, 16, (c, i) => (verdicts[i].listed ? getCoinDetail(c.market.id).catch(() => null) : Promise.resolve(null)));

  const taken = new Set(REGISTRY.map((a) => a.id));
  const missingImages = REGISTRY.filter((a) => !marketById.has(a.coingeckoId)).map((a) => a.coingeckoId);
  const extraImages = missingImages.length ? await getCoinImages(missingImages).catch(() => ({}) as Record<string, string>) : {};
  const entry = (asset: Asset, listed: boolean, usd: number | null | undefined): CatalogEntry => {
    const m = marketById.get(asset.coingeckoId);
    return {
      asset,
      listed,
      liquidityUsd: usd ?? null,
      liquidityLabel: typeof usd === "number" ? liquidityLabel(usd) : null,
      volume24hUsd: m?.total_volume ?? null,
      image: m?.image ?? extraImages[asset.coingeckoId] ?? null,
    };
  };

  const featured = REGISTRY.map((a, i) => entry(a, true, curatedLiq[i]));
  const rest: CatalogEntry[] = [];
  candidates.forEach((c, i) => {
    const asset = toDiscoveredAsset(c.market, c.mint, details[i], rwas, taken)!;
    taken.add(asset.id);
    if (verdicts[i].reason) filtered.push({ coingeckoId: c.market.id, name: c.market.name, reason: verdicts[i].reason! });
    rest.push(entry(asset, verdicts[i].listed, candidateLiq[i]));
  });
  // Featured (curated order) first, then the rest by 24h volume.
  rest.sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  return { entries: [...featured, ...rest], filtered };
}

const CURATED_ONLY: Catalog = {
  entries: REGISTRY.map((asset) => ({ asset, listed: true, liquidityUsd: null, liquidityLabel: null, volume24hUsd: null, image: null })),
  filtered: [],
};

// shortcut: per-process cache like the CoinGecko client's; a cold instance builds it once (~130 calls, a few seconds).
let state: { at: number; catalog: Catalog } | null = null;
let pending: Promise<Catalog> | null = null;

function refresh(): Promise<Catalog> {
  pending ??= buildCatalog()
    .then((catalog) => {
      state = { at: Date.now(), catalog };
      console.info(`[catalog] ${catalog.entries.filter((e) => e.listed).length} listed, ${catalog.filtered.length} filtered`);
      return catalog;
    })
    .catch((err) => {
      console.error("[catalog] build failed, using the curated list:", err instanceof Error ? err.message : err);
      state = state ?? { at: Date.now() - TTL.metadata + 60_000, catalog: CURATED_ONLY }; // retry in a minute
      return state.catalog;
    })
    .finally(() => (pending = null));
  return pending;
}

/** Hourly; a stale catalog is served while the next one builds, so only a cold start waits. */
export async function getCatalog(): Promise<Catalog> {
  if (!state) return refresh();
  if (Date.now() - state.at > TTL.metadata) void refresh();
  return state.catalog;
}

/** Any known asset by id (curated without a network call). */
export async function findKnownAsset(id: string): Promise<Asset | undefined> {
  return findAsset(id) ?? (await getCatalog()).entries.find((e) => e.asset.id === id)?.asset;
}

/** Whether new buys are allowed. Curated assets always are (no network call); discovered ones when listed. */
export async function isListed(id: string): Promise<boolean> {
  if (findAsset(id)) return true;
  return !!(await getCatalog()).entries.find((e) => e.asset.id === id)?.listed;
}

/** Test hook. */
export const resetCatalog = () => {
  state = null;
  pending = null;
};

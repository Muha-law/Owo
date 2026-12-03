// Checks every registry entry against the live CoinGecko API.
// Usage: npx tsx scripts/verify-registry.ts   (reads COINGECKO_API_KEY from .env.local)
import { existsSync } from "node:fs";
import { REGISTRY } from "../src/lib/assets/registry";
import { getCoinDetail, solanaMintOf } from "../src/lib/coingecko/coins";
import { getCoinMarkets, XSTOCKS_CATEGORY } from "../src/lib/coingecko/markets";
import { getSimplePrices } from "../src/lib/coingecko/prices";
import { getRwaIssuer, getRwaMarkets } from "../src/lib/coingecko/rwa";
import { coinGeckoConfig } from "../src/lib/config/env";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local"); // env is read lazily, so this runs before any call

  const config = coinGeckoConfig();
  console.log(`CoinGecko plan: ${config.plan} (${config.baseUrl})\n`);

  const ids = REGISTRY.map((a) => a.coingeckoId);
  const rwaIds = REGISTRY.flatMap((a) => (a.rwaId ? [a.rwaId] : []));
  const [prices, xstocks, rwas] = await Promise.all([
    getSimplePrices(ids),
    getCoinMarkets({ vsCurrency: "usd", category: XSTOCKS_CATEGORY }),
    getRwaMarkets({ ids: rwaIds }),
  ]);
  const inXstocks = new Set(xstocks.map((c) => c.id));
  const issuerIds = [...new Set(REGISTRY.flatMap((a) => (a.issuerId ? [a.issuerId] : [])))];
  const issuerTokens = new Map<string, Set<string>>();
  for (const id of issuerIds) issuerTokens.set(id, new Set((await getRwaIssuer(id)).tokens.map((t) => t.id)));

  const usd = (n: number | null | undefined) => (n == null ? "-" : `$${n.toFixed(2)}`);
  const ngn = (n: number | null | undefined) => (n == null ? "-" : `NGN ${Math.round(n).toLocaleString("en-US")}`);

  const rows: string[][] = [];
  let failures = 0;
  for (const asset of REGISTRY) {
    const detail = await getCoinDetail(asset.coingeckoId); // sequential: stays inside per-minute limits
    const liveMint = solanaMintOf(detail);
    const mintOk = liveMint === asset.solanaMint;
    const price = prices[asset.coingeckoId];
    const issuerOk = !asset.issuerId || issuerTokens.get(asset.issuerId)?.has(asset.coingeckoId) === true;
    if (!issuerOk) failures++;
    if (!mintOk || price?.usd == null || price?.ngn == null) failures++;
    rows.push([
      asset.name,
      asset.coingeckoId,
      asset.solanaMint,
      mintOk ? "ok" : `MISMATCH (live: ${liveMint ?? "none"})`,
      usd(price?.usd),
      ngn(price?.ngn),
      asset.kind === "stock" || asset.kind === "etf" ? (inXstocks.has(asset.coingeckoId) ? "yes" : "NO") : "n/a",
      usd(rwas.find((r) => r.id === asset.rwaId)?.tokenized_market_data.current_price),
      asset.issuerId ? `${asset.issuerId} ${issuerOk ? "ok" : "MISSING"}` : "-",
    ]);
  }

  const header = [
    "Name",
    "CoinGecko ID",
    "Solana mint",
    "Mint check",
    "USD",
    "NGN",
    "xStocks cat.",
    "RWA (all issuers) USD",
    "Issuer check",
  ];
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join("  ");
  console.log(line(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  rows.forEach((r) => console.log(line(r)));
  console.log(`\n${REGISTRY.length - failures}/${REGISTRY.length} entries verified.`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exitCode = 1;
});

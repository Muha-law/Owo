// Rebuilds src/lib/assets/catalog-snapshot.json, the catalog served on a cold server until the first background
// refresh finishes (metadata only, no market data). Run after changing the overrides, and now and then:
//   npx tsx --env-file=.env.local scripts/snapshot-catalog.ts
import { writeFileSync } from "node:fs";
import { buildCatalog } from "../src/lib/assets/catalog";

async function main() {
  const t = Date.now();
  const catalog = await buildCatalog();
  const listed = catalog.entries.filter((e) => e.listed);
  if (listed.length < 11) throw new Error(`only ${listed.length} listed: refusing to write a broken snapshot`);
  // Metadata only (ids, names, tickers, mints, kind, listed flag, filter reasons). Prices, volumes, liquidity and
  // logos always come from live calls, so none are committed.
  const entries = catalog.entries.map(({ asset, listed }) => ({ asset, listed }));
  writeFileSync(
    "src/lib/assets/catalog-snapshot.json",
    JSON.stringify({ generatedAt: new Date().toISOString(), entries, filtered: catalog.filtered }, null, 1) + "\n",
  );
  console.log(`snapshot: ${catalog.entries.length} known, ${listed.length} listed, ${catalog.filtered.length} filtered (${Date.now() - t} ms)`);
  for (const f of catalog.filtered.filter((f) => f.reason.startsWith("excluded"))) console.log(`  ${f.name}: ${f.reason}`);
}
void main();

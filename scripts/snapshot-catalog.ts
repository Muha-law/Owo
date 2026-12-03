// Rebuilds src/lib/assets/catalog-snapshot.json, the catalog served on a cold server until the first background
// refresh finishes (public CoinGecko data only). Run after changing the overrides, and now and then:
//   npx tsx --env-file=.env.local scripts/snapshot-catalog.ts
import { writeFileSync } from "node:fs";
import { buildCatalog } from "../src/lib/assets/catalog";

async function main() {
  const t = Date.now();
  const catalog = await buildCatalog();
  const listed = catalog.entries.filter((e) => e.listed);
  if (listed.length < 11) throw new Error(`only ${listed.length} listed: refusing to write a broken snapshot`);
  writeFileSync("src/lib/assets/catalog-snapshot.json", JSON.stringify({ generatedAt: new Date().toISOString(), ...catalog }, null, 1) + "\n");
  console.log(`snapshot: ${catalog.entries.length} known, ${listed.length} listed, ${catalog.filtered.length} filtered (${Date.now() - t} ms)`);
  for (const f of catalog.filtered.filter((f) => f.reason.startsWith("excluded"))) console.log(`  ${f.name}: ${f.reason}`);
}
void main();

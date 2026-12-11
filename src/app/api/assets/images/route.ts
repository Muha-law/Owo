import { connection } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";
import { getCoinImages } from "@/lib/coingecko/markets";

/** GET /api/assets/images → { images: { assetId: url } }: CoinGecko's logo for each known asset (hourly catalog). */
export async function GET() {
  await connection(); // per request (cached in memory for 1h), not prerendered at build, which would call CoinGecko
  try {
    const { entries } = await getCatalog();
    // A cold server serves the committed snapshot (no logos) until its background refresh: ask CoinGecko directly.
    const missing = entries.filter((e) => !e.image).map((e) => e.asset.coingeckoId);
    const extra: Record<string, string> = missing.length ? await getCoinImages(missing).catch(() => ({})) : {};
    const images = Object.fromEntries(
      entries.flatMap((e) => {
        const url = e.image ?? extra[e.asset.coingeckoId];
        return url ? [[e.asset.id, url]] : [];
      }),
    );
    // An empty answer is never cached, so the next visit tries again instead of showing letter tiles for an hour.
    const cache = Object.keys(images).length ? "public, max-age=3600" : "no-store";
    return Response.json({ images, source: "CoinGecko" }, { headers: { "cache-control": cache } });
  } catch (err) {
    return errorResponse(err);
  }
}

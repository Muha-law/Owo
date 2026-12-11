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
    const extra: Record<string, string> = missing.length
      ? await getCoinImages(missing).catch((err: { kind?: string; status?: number; message?: string }) => {
          console.error("[logos] fallback failed:", err?.kind ?? "error", err?.status ?? "-", err?.message ?? String(err));
          return {};
        })
      : {};
    const images = Object.fromEntries(
      entries.flatMap((e) => {
        const url = e.image ?? extra[e.asset.coingeckoId];
        return url ? [[e.asset.id, url]] : [];
      }),
    );
    // Only a complete map is cached for the hour; a partial one for a minute; an empty one never, so a bad moment
    // upstream doesn't pin letter tiles.
    const count = Object.keys(images).length;
    const cache = count === 0 ? "no-store" : count < entries.length ? "public, max-age=60" : "public, max-age=3600";
    if (count < entries.length) console.warn(`[logos] ${count} of ${entries.length} logos`);
    return Response.json({ images, source: "CoinGecko" }, { headers: { "cache-control": cache } });
  } catch (err) {
    return errorResponse(err);
  }
}

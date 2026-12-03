import { connection } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";

/** GET /api/assets/images → { images: { assetId: url } }: CoinGecko's logo for each known asset (hourly catalog). */
export async function GET() {
  await connection(); // per request (cached in memory for 1h), not prerendered at build, which would call CoinGecko
  try {
    const { entries } = await getCatalog();
    const images = Object.fromEntries(entries.filter((e) => e.image).map((e) => [e.asset.id, e.image]));
    return Response.json({ images, source: "CoinGecko" }, { headers: { "cache-control": "public, max-age=3600" } });
  } catch (err) {
    return errorResponse(err);
  }
}

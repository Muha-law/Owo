import { connection } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { REGISTRY } from "@/lib/assets/registry";
import { getCoinImages } from "@/lib/coingecko/markets";

/** GET /api/assets/images → { images: { assetId: url } }: CoinGecko's logo for each registry asset. */
export async function GET() {
  await connection(); // per request (cached in memory for 1h), not prerendered at build, which would call CoinGecko
  try {
    const byCoin = await getCoinImages(REGISTRY.map((a) => a.coingeckoId));
    const images = Object.fromEntries(REGISTRY.filter((a) => byCoin[a.coingeckoId]).map((a) => [a.id, byCoin[a.coingeckoId]]));
    return Response.json({ images, source: "CoinGecko" }, { headers: { "cache-control": "public, max-age=3600" } });
  } catch (err) {
    return errorResponse(err);
  }
}

import { z } from "zod";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { getCatalog } from "@/lib/assets/catalog";
import { ASSET_KINDS } from "@/lib/assets/registry";
import { getQuotes, type CatalogRow } from "@/lib/assets/quotes";

const Query = z.object({ kind: z.enum(ASSET_KINDS).optional() });

/** Every known asset with its CoinGecko quote. Explore shows the `listed` ones; Home values any holding. */
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = Query.safeParse(params);
  if (!query.success) return errorJson(400, "invalid_query", `kind must be one of: ${ASSET_KINDS.join(", ")}`);

  const { kind } = query.data;
  try {
    const entries = (await getCatalog()).entries.filter((e) => !kind || e.asset.kind === kind);
    const quoted = await getQuotes(entries.map((e) => e.asset));
    const assets: CatalogRow[] = quoted.map((a, i) => ({
      ...a,
      listed: entries[i].listed,
      liquidityLabel: entries[i].liquidityLabel,
      volume24hUsd: entries[i].volume24hUsd,
    }));
    return Response.json({ assets, source: "CoinGecko" });
  } catch (err) {
    return errorResponse(err);
  }
}

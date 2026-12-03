import { z } from "zod";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { findKnownAsset } from "@/lib/assets/catalog";
import { CHART_RANGES, getPriceChart } from "@/lib/coingecko/charts";

const Query = z.object({ range: z.enum(CHART_RANGES).default("1D") });

export async function GET(request: Request, ctx: RouteContext<"/api/assets/[id]/chart">) {
  const { id } = await ctx.params;
  const asset = await findKnownAsset(id);
  if (!asset) return errorJson(404, "not_found", `Unknown asset: ${id}`);

  const query = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return errorJson(400, "invalid_query", `range must be one of: ${CHART_RANGES.join(", ")}`);

  try {
    const { days, prices } = await getPriceChart(asset.coingeckoId, query.data.range);
    // `days` tells the UI when "All" was capped to 365 on a Demo key.
    return Response.json({ id, range: query.data.range, days, prices, source: "CoinGecko" });
  } catch (err) {
    return errorResponse(err);
  }
}

import { errorJson, errorResponse } from "@/lib/api/respond";
import { findAsset } from "@/lib/assets/registry";
import { getFairPrice } from "@/lib/fairprice/service";

export async function GET(_request: Request, ctx: RouteContext<"/api/assets/[id]/fairprice">) {
  const { id } = await ctx.params;
  const asset = findAsset(id);
  if (!asset) return errorJson(404, "not_found", `Unknown asset: ${id}`);

  try {
    return Response.json({ ...(await getFairPrice(asset)), source: "CoinGecko" });
  } catch (err) {
    return errorResponse(err);
  }
}

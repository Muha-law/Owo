import { errorJson, errorResponse } from "@/lib/api/respond";
import { findKnownAsset } from "@/lib/assets/catalog";
import { getAssetDetail } from "@/lib/assets/detail";
import { getMintUnits } from "@/lib/solana/balances";

export async function GET(_request: Request, ctx: RouteContext<"/api/assets/[id]">) {
  const { id } = await ctx.params;
  const asset = await findKnownAsset(id);
  if (!asset) return errorJson(404, "not_found", `Unknown asset: ${id}`);

  try {
    // multiplier: xStocks' Token-2022 UI multiplier (dividends since launch); null if the chain read fails.
    const [detail, units] = await Promise.all([getAssetDetail(asset), asset.kind === "stock" || asset.kind === "etf" ? getMintUnits(asset.solanaMint).catch(() => null) : null]);
    return Response.json({ asset: detail, multiplier: units?.multiplier ?? null, source: "CoinGecko; multiplier: Solana RPC" });
  } catch (err) {
    return errorResponse(err);
  }
}

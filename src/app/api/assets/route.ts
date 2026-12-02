import { z } from "zod";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { ASSET_KINDS, REGISTRY } from "@/lib/assets/registry";
import { getQuotes } from "@/lib/assets/quotes";

const Query = z.object({ kind: z.enum(ASSET_KINDS).optional() });

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = Query.safeParse(params);
  if (!query.success) return errorJson(400, "invalid_query", `kind must be one of: ${ASSET_KINDS.join(", ")}`);

  const { kind } = query.data;
  try {
    const assets = await getQuotes(kind ? REGISTRY.filter((a) => a.kind === kind) : REGISTRY);
    return Response.json({ assets, source: "CoinGecko" });
  } catch (err) {
    return errorResponse(err);
  }
}

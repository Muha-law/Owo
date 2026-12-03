import { NextResponse, type NextRequest } from "next/server";
import { findKnownAsset, isListed } from "@/lib/assets/catalog";

// With Cache Components the page shell streams first (status 200), so notFound() in the page can't
// set a 404. Rewriting unknown ids to a path no route matches makes Next serve app/not-found.tsx
// with a real 404 status. (A rewrite's own `status` option is ignored for page targets.)
export const config = { matcher: ["/asset/:id", "/buy/:id", "/sell/:id"] };

export async function proxy(request: NextRequest) {
  const raw = request.nextUrl.pathname.split("/")[2] ?? "";
  let id = "";
  try {
    id = decodeURIComponent(raw);
  } catch {
    // malformed %-escape: treat as unknown
  }
  const asset = await findKnownAsset(id); // curated ids answer without a network call
  const page = request.nextUrl.pathname.split("/")[1];
  // Dollars (USDC) have an asset page but nothing to buy or sell: /buy/usdc is unknown too. Below the liquidity
  // floor an asset can still be viewed and sold, not bought.
  if (!asset || (asset.kind === "cash" && page !== "asset") || (page === "buy" && !(await isListed(asset.id)))) {
    return NextResponse.rewrite(new URL("/_unknown-asset", request.url));
  }
}

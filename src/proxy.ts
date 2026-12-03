import { NextResponse, type NextRequest } from "next/server";
import { findAsset } from "@/lib/assets/registry";

// With Cache Components the page shell streams first (status 200), so notFound() in the page can't
// set a 404. Rewriting unknown ids to a path no route matches makes Next serve app/not-found.tsx
// with a real 404 status. (A rewrite's own `status` option is ignored for page targets.)
export const config = { matcher: ["/asset/:id", "/buy/:id", "/sell/:id"] };

export function proxy(request: NextRequest) {
  const raw = request.nextUrl.pathname.split("/")[2] ?? "";
  let id = "";
  try {
    id = decodeURIComponent(raw);
  } catch {
    // malformed %-escape: treat as unknown
  }
  const asset = findAsset(id);
  // Dollars (USDC) have an asset page but nothing to buy or sell: /buy/usdc is unknown too.
  if (!asset || (asset.kind === "cash" && !request.nextUrl.pathname.startsWith("/asset/"))) {
    return NextResponse.rewrite(new URL("/_unknown-asset", request.url));
  }
}

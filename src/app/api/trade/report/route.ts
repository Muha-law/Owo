import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { findKnownAsset } from "@/lib/assets/catalog";

const limit = createRateLimiter(20, 60_000);
const STEPS = ["build", "sign", "execute"];
const CODE = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * POST /api/trade/report { step, code, asset, side }: the browser tells us a trade failed (signing happens there, so
 * the server wouldn't see it otherwise). Only these short fields are accepted and logged, never transactions or keys.
 */
export async function POST(request: Request) {
  if (!limit(clientIp(request)).ok) return new Response(null, { status: 429 });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const step = String(b?.step ?? "");
  const code = String(b?.code ?? "");
  const asset = await findKnownAsset(String(b?.asset ?? ""));
  const side = b?.side === "buy" || b?.side === "sell" ? b.side : null;
  if (!STEPS.includes(step) || !CODE.test(code) || !asset || !side) return new Response(null, { status: 400 });
  console.error(`[trade] client reported failure: step=${step} code=${code} asset=${asset.id} side=${side}`);
  return new Response(null, { status: 204 });
}

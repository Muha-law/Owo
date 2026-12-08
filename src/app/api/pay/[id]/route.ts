import { isAddress } from "@solana/kit";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { flagOn } from "@/lib/flags";
import { buildPayment } from "@/lib/payday/build";
import { toPublic } from "@/lib/payday/request";
import { settleThrottled } from "@/lib/payday/settle";
import { getRequest } from "@/lib/payday/store";
import { WITHDRAW_ERROR_COPY } from "@/lib/withdraw/errors";

const readLimit = createRateLimiter(60, 60_000);
const buildLimit = createRateLimiter(10, 60_000);

/** The request behind a public link, or the 404 to answer (Payday off, bad or unknown id). */
async function load(ctx: RouteContext<"/api/pay/[id]">) {
  const { id } = await ctx.params;
  if (!(await flagOn("payday_enabled")) || !/^[\w-]{16}$/.test(id)) return null;
  return getRequest(id);
}

/** GET /api/pay/:id → public fields only (first name, amount, description, paid, the Solana Pay URL). Polled by the pay page. */
export async function GET(request: Request, ctx: RouteContext<"/api/pay/[id]">) {
  if (!readLimit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  try {
    const r = await load(ctx);
    if (!r) return new Response(null, { status: 404 });
    const checked = await settleThrottled(r).catch((err) => (console.error(`[payday] check failed: ${err instanceof Error ? err.message : "error"}`), r));
    return Response.json(toPublic(checked), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/pay/:id { payer } → { transaction, lastValidBlockHeight }: the unsigned payment for the payer's wallet to sign and send. */
export async function POST(request: Request, ctx: RouteContext<"/api/pay/[id]">) {
  if (!buildLimit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  const body = (await request.json().catch(() => null)) as { payer?: unknown } | null;
  const payer = typeof body?.payer === "string" && isAddress(body.payer) ? body.payer : null;
  if (!payer) return errorJson(400, "invalid_payer", "Connect a Solana wallet first");
  try {
    const r = await load(ctx);
    if (!r) return new Response(null, { status: 404 });
    if (r.paid) return errorJson(409, "already_paid", "This request is already paid.");
    const tx = await buildPayment(r, payer);
    if (!tx.ok) return errorJson(400, tx.error, WITHDRAW_ERROR_COPY[tx.error].body.replace("Your balance", "This wallet's balance"));
    return Response.json({ transaction: tx.transaction, lastValidBlockHeight: tx.lastValidBlockHeight });
  } catch (err) {
    return errorResponse(err);
  }
}

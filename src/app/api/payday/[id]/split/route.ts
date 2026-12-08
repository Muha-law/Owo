import { z } from "zod";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { paydayUser } from "@/lib/payday/guard";
import { planSplit } from "@/lib/payday/split";
import { appliedRule, claimLeg, finishLeg, getRequest, getRule } from "@/lib/payday/store";

type Ctx = RouteContext<"/api/payday/[id]/split">;

const Claim = z.object({ to: z.string().max(100), raw: z.string().regex(/^\d{1,15}$/) });
const Finish = z.discriminatedUnion("status", [
  z.object({ to: z.string().max(100), status: z.literal("released") }),
  z.object({ to: z.string().max(100), status: z.enum(["success", "failed", "pending"]), signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/).nullable() }),
]);

/** The user's own paid request, else the response to send. */
async function owned(request: Request, ctx: Ctx) {
  const user = await paydayUser(request);
  if (typeof user !== "string") return user;
  const r = await getRequest((await ctx.params).id);
  return r?.user === user && r.paid ? { user, id: r.id, usd: r.paid.usd } : errorJson(404, "not_found", "Unknown payment");
}

/**
 * POST { to, raw } → 204: claims one leg right before the wallet signs it. 409 if it ran before (another tab, a reload)
 * or isn't what the user's split says. Nothing is built, signed or sent here.
 */
export async function POST(request: Request, ctx: Ctx) {
  try {
    const r = await owned(request, ctx);
    if (r instanceof Response) return r;
    const body = Claim.safeParse(await request.json().catch(() => null));
    if (!body.success) return errorJson(400, "invalid_leg", "Invalid request");
    const { to, raw } = body.data;
    const rule = (await appliedRule(r.id)) ?? (await getRule(r.user));
    const leg = rule && planSplit(r.usd, rule).find((l) => l.to === to);
    if (!leg || leg.skipped || leg.raw !== raw || !(await claimLeg(r.id, rule, to))) return errorJson(409, "leg_taken", "This part already ran, or your split changed. Reload the page.");
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

/** PATCH { to, status, signature } → 204: how a claimed leg ended; "released" frees one the wallet never signed. */
export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const r = await owned(request, ctx);
    if (r instanceof Response) return r;
    const body = Finish.safeParse(await request.json().catch(() => null));
    if (!body.success) return errorJson(400, "invalid_leg", "Invalid request");
    const b = body.data;
    const ok = await finishLeg(r.id, b.to, b.status === "released" ? null : { status: b.status, signature: b.signature });
    return ok ? new Response(null, { status: 204 }) : errorJson(409, "leg_final", "This part is already final");
  } catch (err) {
    return errorResponse(err);
  }
}

import { timingSafeEqual } from "node:crypto";
import { errorResponse } from "@/lib/api/respond";
import { UPCOMING_NGX } from "@/lib/assets/upcoming";
import { adminToken } from "@/lib/config/env";
import { interestCounts } from "@/lib/interest/store";

/**
 * GET /api/admin/interest → { counts: { assetId: n } }. Open in development; in production only with
 * `Authorization: Bearer <ADMIN_TOKEN>`, and 404 without it (or when ADMIN_TOKEN is unset).
 */
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    const expected = adminToken();
    const given = Buffer.from(request.headers.get("authorization") ?? "");
    const want = Buffer.from(`Bearer ${expected ?? ""}`);
    if (!expected || given.length !== want.length || !timingSafeEqual(given, want)) return new Response("Not found", { status: 404 });
  }
  try {
    const counts = await interestCounts(UPCOMING_NGX.map((s) => s.id));
    return Response.json({ counts }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

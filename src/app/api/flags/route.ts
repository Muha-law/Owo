import { readFlags } from "@/lib/flags";

/** GET /api/flags → { payday_enabled, ... }: public, so the app can show or hide features without a redeploy. */
export async function GET() {
  return Response.json(await readFlags(), { headers: { "cache-control": "no-store" } });
}

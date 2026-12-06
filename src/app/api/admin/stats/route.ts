import { errorJson, errorResponse } from "@/lib/api/respond";
import { UPCOMING_NGX } from "@/lib/assets/upcoming";
import { adminOf } from "@/lib/auth/admin";
import { isFlag, readFlags, setFlag } from "@/lib/flags";
import { interestCounts } from "@/lib/interest/store";
import { readStats } from "@/lib/stats/store";

const notFound = () => new Response("Not found", { status: 404 });

/** GET /api/admin/stats → { stats, flags, notify }: admins only (ADMIN_USER_IDS); 404 for everyone else. */
export async function GET(request: Request) {
  if (!(await adminOf(request))) return notFound();
  try {
    const [stats, flags, notify] = await Promise.all([readStats(), readFlags(), interestCounts(UPCOMING_NGX.map((s) => s.id))]);
    return Response.json({ stats, flags, notify, upcoming: UPCOMING_NGX.map((s) => ({ id: s.id, name: s.name })) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/admin/stats { flag, on } → { flags }: flips a feature toggle at runtime. */
export async function POST(request: Request) {
  const admin = await adminOf(request);
  if (!admin) return notFound();
  const b = (await request.json().catch(() => null)) as { flag?: unknown; on?: unknown } | null;
  if (!isFlag(b?.flag) || typeof b?.on !== "boolean") return errorJson(400, "invalid", "Unknown flag");
  try {
    await setFlag(b.flag, b.on);
    console.log(`[admin] flag ${b.flag} set ${b.on ? "on" : "off"}`); // no user id in logs
    return Response.json({ flags: await readFlags() }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

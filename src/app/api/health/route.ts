import { connection } from "next/server";
import pkg from "../../../../package.json";

export async function GET() {
  await connection(); // the timestamp must be per request, not baked in at build
  return Response.json({ status: "ok", timestamp: new Date().toISOString(), version: pkg.version });
}

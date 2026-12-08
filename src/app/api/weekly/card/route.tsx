import { ImageResponse } from "next/og";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson } from "@/lib/api/respond";
import { findKnownAsset } from "@/lib/assets/catalog";
import { count, later } from "@/lib/stats/store";

const limit = createRateLimiter(30, 60_000);

/** A percentage from the query: finite, within ±1000, else null (never free text). */
function pct(v: string | null): number | null {
  if (v === null || !/^-?\d{1,4}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return Math.abs(n) <= 1000 ? n : null;
}
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;

/**
 * GET /api/weekly/card?p=&n=&d=&dp=&t=&s= → 1080×1920 PNG for sharing owó Weekly. Percentages and a trade count only:
 * never amounts or the wallet. p: portfolio %, n: naira vs dollar %, d: catalogue asset id + dp: its %, t: trades,
 * s=1: "since you joined". Everything is validated; unknown values are left off the card.
 */
export async function GET(request: Request) {
  if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
  const q = new URL(request.url).searchParams;
  const p = pct(q.get("p"));
  const n = pct(q.get("n"));
  const dp = pct(q.get("dp"));
  const id = q.get("d");
  const driver = id && /^[a-z0-9-]{1,60}$/.test(id) && dp !== null ? await findKnownAsset(id) : undefined;
  const t = /^\d{1,3}$/.test(q.get("t") ?? "") ? Number(q.get("t")) : null;
  const period = q.get("s") === "1" ? "Since I joined" : "My week";
  later(() => count("share_cards"));

  const lines: { label: string; value: string; up?: boolean }[] = [];
  if (driver && dp !== null) lines.push({ label: `Top mover: ${driver.name}`, value: signed(dp), up: dp >= 0 });
  if (n !== null) lines.push({ label: "Naira vs dollar", value: signed(n), up: n >= 0 });
  if (t !== null) lines.push({ label: "Trades", value: String(t) });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0f1a15", color: "#ffffff", padding: "120px 96px" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 64, fontWeight: 700 }}>
          <span style={{ color: "#7ee0ac" }}>owó</span>
          <span style={{ marginLeft: 24, color: "#a9b5ae", fontSize: 44, fontWeight: 400 }}>Weekly</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 260 }}>
          <span style={{ fontSize: 56, color: "#a9b5ae" }}>{period}</span>
          <span style={{ fontSize: 220, fontWeight: 700, letterSpacing: -6, color: p === null ? "#ffffff" : p >= 0 ? "#7ee0ac" : "#ff8a7a" }}>
            {p === null ? "–" : signed(p)}
          </span>
          <span style={{ fontSize: 40, color: "#a9b5ae" }}>portfolio, at today&apos;s holdings</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 120 }}>
          {lines.map((l) => (
            <div key={l.label} style={{ display: "flex", justifyContent: "space-between", borderTop: "2px solid #24352d", padding: "40px 0", fontSize: 52 }}>
              <span style={{ color: "#d9e2dc" }}>{l.label}</span>
              <span style={{ fontWeight: 700, color: l.up === undefined ? "#ffffff" : l.up ? "#7ee0ac" : "#ff8a7a" }}>{l.value}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", fontSize: 36, color: "#a9b5ae", gap: 16 }}>
          <span>Own US stocks and dollars from Nigeria</span>
          <span>Powered by CoinGecko</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, headers: { "cache-control": "public, max-age=3600" } },
  );
}

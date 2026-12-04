import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { errorJson, errorResponse } from "@/lib/api/respond";
import { fonbnkConfig, fonbnkUrl } from "@/lib/onramp/fonbnk";
import { isSolanaAddress } from "@/lib/solana/address";

const limit = createRateLimiter(30, 60_000);
const NO_STORE = { "cache-control": "no-store" };

/**
 * GET /api/onramp/fonbnk → { mode }: whether the naira button shows, and if it's test mode.
 * GET /api/onramp/fonbnk?address=…&amount=… → 302 to a freshly signed Fonbnk link (opened in a new tab: their
 * widget uses Cloudflare Turnstile, which embedded views often fail). The secret never leaves the server.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams; // outside try: makes the route dynamic at build time
  try {
    const config = fonbnkConfig();
    const address = params.get("address");
    if (address === null) return Response.json({ mode: config.mode }, { headers: NO_STORE });

    if (!limit(clientIp(request)).ok) return errorJson(429, "rate_limited", "Too many requests. Try again in a minute.");
    if (config.mode === "off") return errorJson(404, "not_available", "Paying with naira isn't available yet.");
    if (!isSolanaAddress(address)) return errorJson(400, "invalid_address", "That isn't a Solana address.");
    const raw = params.get("amount");
    const amount = raw ? Number(raw) : null;
    if (amount !== null && !(Number.isInteger(amount) && amount > 0 && amount <= 100_000_000)) {
      return errorJson(400, "invalid_amount", "Enter a whole naira amount.");
    }
    return new Response(null, { status: 302, headers: { ...NO_STORE, location: fonbnkUrl(config, address, amount) } });
  } catch (err) {
    return errorResponse(err);
  }
}

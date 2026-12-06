import { errorJson, errorResponse } from "@/lib/api/respond";
import { sendPush } from "@/lib/alerts/push";
import { alertMessage, type Market } from "@/lib/alerts/rules";
import { allAlerts, allSubs, claimAlert, removeSub } from "@/lib/alerts/store";
import { findKnownAsset } from "@/lib/assets/catalog";
import { getSimplePrices } from "@/lib/coingecko/prices";
import { cronSecret, pushConfig } from "@/lib/config/env";
import { getEarnApr } from "@/lib/earn/lend";
import { flagOn } from "@/lib/flags";
import { settlePending } from "@/lib/payday/settle";
import { checkFeeWallet } from "@/lib/sponsor/lowBalance";

/**
 * GET /api/alerts/check: run by the Vercel schedule in vercel.json (about every 30 minutes). Reads every alert in one
 * Redis call, prices in one CoinGecko call, the Earn rate from Jupiter, then sends and removes the alerts that fired.
 * Also warns the owner when the sponsored-fee wallet runs low, and checks unpaid Payday links (neither blocks the alerts).
 */
export async function GET(request: Request) {
  const secret = cronSecret();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const payday = (await flagOn("payday_enabled"))
    ? await settlePending().then((s) => s.length, (err) => (console.error(`[payday] check failed: ${err instanceof Error ? err.message : "error"}`), null))
    : null;
  if (payday) console.log(`[payday] ${payday} request(s) paid`);
  if (!pushConfig()) return errorJson(503, "alerts_unavailable", "Alerts aren't set up on this server yet.");
  const feeWallet = await checkFeeWallet().catch((err) => {
    console.error(`[alerts] fee wallet check failed: ${err instanceof Error ? err.message : "error"}`);
    return null;
  });
  try {
    const alerts = await allAlerts();
    if (!alerts.length) return Response.json({ checked: 0, sent: 0, ...(feeWallet && { feeWallet }) });

    const assetIds = [...new Set(alerts.flatMap((a) => (a.type === "price" ? [a.assetId] : [])))];
    const assets = (await Promise.all(assetIds.map((id) => findKnownAsset(id)))).flatMap((a) => (a ? [a] : []));
    const wantsApr = alerts.some((a) => a.type === "apr");
    const [prices, apr] = await Promise.all([
      getSimplePrices([...new Set(["usd-coin", ...assets.map((a) => a.coingeckoId)])]),
      wantsApr ? getEarnApr().catch(() => null) : null,
    ]);
    const market: Market = {
      prices: Object.fromEntries(assets.flatMap((a) => (prices[a.coingeckoId]?.usd !== undefined ? [[a.id, prices[a.coingeckoId]!.usd!]] : []))),
      ngnPerUsd: prices["usd-coin"]?.ngn ?? null,
      apr,
    };

    const due = alerts.flatMap((a) => {
      const message = alertMessage(a, market);
      return message ? [{ a, message }] : [];
    });
    if (!due.length) return Response.json({ checked: alerts.length, sent: 0 });

    const subs = await allSubs();
    let sent = 0;
    for (const { a, message } of due) {
      if ((await claimAlert(a.id)) !== 1) continue; // another run already took it
      for (const s of subs.filter((s) => s.user === a.user)) {
        const r = await sendPush(s, message);
        if (r === "sent") sent++;
        if (r === "gone") await removeSub(null, s.sub.endpoint);
      }
    }
    return Response.json({ checked: alerts.length, fired: due.length, sent });
  } catch (err) {
    return errorResponse(err);
  }
}

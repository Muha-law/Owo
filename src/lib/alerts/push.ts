import webpush from "web-push";
import { pushConfig } from "@/lib/config/env";
import type { StoredSub } from "./store";

/** Sends one notification. "gone": the browser unsubscribed (404/410), so the subscription should be removed. */
export async function sendPush(s: StoredSub, payload: { title: string; body: string; url: string }): Promise<"sent" | "gone" | "failed"> {
  const config = pushConfig();
  if (!config) return "failed";
  try {
    await webpush.sendNotification(s.sub, JSON.stringify(payload), {
      vapidDetails: { subject: "https://owo-flame.vercel.app", publicKey: config.publicKey, privateKey: config.privateKey },
      TTL: 6 * 3600, // a price alert is stale after a few hours
    });
    return "sent";
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[alerts] push failed:", status ?? (err instanceof Error ? err.message : "error")); // never the subscription
    return "failed";
  }
}

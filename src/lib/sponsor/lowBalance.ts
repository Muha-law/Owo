import { sendPush } from "@/lib/alerts/push";
import { allSubs, removeSub } from "@/lib/alerts/store";
import { solanaRpcUrl } from "@/lib/config/env";
import { inMemory, redis } from "@/lib/interest/store";
import { rpc } from "@/lib/solana/balances";
import { sponsorNetwork } from "./network";
import { sponsorSigner } from "./wallet";

export const LOW_BALANCE_LAMPORTS = 20_000_000; // 0.02 SOL
const DAY_S = 86_400;
let memoryNotifiedAt = 0;

/**
 * Pushes "fee wallet low" to SPONSOR_ALERT_USER's devices (a Privy user id) when the fee wallet holds under 0.02 SOL,
 * at most once a day. The wallet is the sponsor key's address on the sponsor network (development), or the public
 * SPONSOR_ADDRESS on mainnet: production never needs the secret for this. Null when neither is set.
 */
export async function checkFeeWallet(now = Date.now()): Promise<{ network: string; lamports: number; notified: boolean } | null> {
  const net = sponsorNetwork();
  const wallet = net ? (await sponsorSigner())?.address : process.env.SPONSOR_ADDRESS;
  if (!wallet) return null;
  const network = net?.name ?? "mainnet";
  const { value: lamports } = await rpc<{ value: number }>("getBalance", [wallet, { commitment: "confirmed" }], net?.rpcUrl ?? solanaRpcUrl());
  const user = process.env.SPONSOR_ALERT_USER;
  if (lamports >= LOW_BALANCE_LAMPORTS || !user) return { network, lamports, notified: false };

  // Claim today's notice first, so overlapping runs send it once.
  let claimed: boolean;
  if (inMemory()) {
    claimed = now - memoryNotifiedAt > DAY_S * 1000;
    if (claimed) memoryNotifiedAt = now;
  } else claimed = (await redis<string | null>(["SET", `sponsor:low:${network}`, "1", "NX", "EX", DAY_S])) === "OK";
  if (!claimed) return { network, lamports, notified: false };

  const sol = (lamports / 1e9).toFixed(4);
  let notified = false;
  for (const s of (await allSubs()).filter((s) => s.user === user)) {
    const r = await sendPush(s, {
      title: "owó fee wallet is low",
      body: `${sol} SOL left on ${network}. Top it up; sponsored fees stop working when it can't pay.`,
      url: "/profile",
    });
    if (r === "sent") notified = true;
    if (r === "gone") await removeSub(null, s.sub.endpoint);
  }
  return { network, lamports, notified };
}

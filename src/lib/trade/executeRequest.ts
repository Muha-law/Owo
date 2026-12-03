import { findKnownAsset, isListed } from "@/lib/assets/catalog";
import type { Asset } from "@/lib/assets/registry";
import type { TradeSide } from "./quote";

// A signed swap transaction is ≤ 1232 bytes on the wire (≈ 1644 base64 chars).
const BASE64_TX = /^[A-Za-z0-9+/]{100,2000}={0,2}$/;
// Jupiter's requestId is a UUID (e.g. 01a23bea-285c-7310-92b5-d805bcd6afbd).
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

export type ExecuteRequest = { asset: Asset; side: TradeSide; requestId: string; signedTransaction: string };

/** "requestId: string(36)" — shape only, never the value (the signed transaction stays out of logs). */
const shape = (v: unknown) => (typeof v === "string" ? `string(${v.length})` : v === null ? "null" : typeof v);

/** Checks POST /api/trade/execute's body. On failure, `problems` names each bad field and its type, for the server log. */
export async function parseExecuteRequest(body: unknown): Promise<{ ok: true; value: ExecuteRequest } | { ok: false; problems: string[] }> {
  if (!body || typeof body !== "object") return { ok: false, problems: [`body: ${shape(body)}`] };
  const b = body as Record<string, unknown>;
  const problems: string[] = [];
  const asset = typeof b.asset === "string" ? await findKnownAsset(b.asset) : undefined;
  if (!asset || asset.kind === "cash") problems.push(`asset: ${shape(b.asset)} is not a tradable asset id`);
  else if (b.side === "buy" && !(await isListed(asset.id))) problems.push(`asset: ${asset.id} is not available to buy`);
  if (b.side !== "buy" && b.side !== "sell") problems.push(`side: ${shape(b.side)} is not buy or sell`);
  if (typeof b.requestId !== "string" || !REQUEST_ID.test(b.requestId)) problems.push(`requestId: ${shape(b.requestId)} doesn't match ${REQUEST_ID}`);
  if (typeof b.signedTransaction !== "string" || !BASE64_TX.test(b.signedTransaction)) {
    problems.push(`signedTransaction: ${shape(b.signedTransaction)} isn't base64 of 100–2000 chars`);
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, value: { asset: asset!, side: b.side as TradeSide, requestId: b.requestId as string, signedTransaction: b.signedTransaction as string } };
}

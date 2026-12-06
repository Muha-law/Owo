import { jupiterApiKey } from "@/lib/config/env";
import type { JupiterOrder } from "@/lib/trade/quote";

/** Jupiter Swap API V2, Meta-Aggregator path (/order + /execute), as recommended in developers.jup.ag/docs/swap. */
const BASE_URL = "https://api.jup.ag/swap/v2";
const TIMEOUT_MS = 10_000;
/** Polling users ask for the same quote; this keeps us well inside Jupiter's per-key rate limit. */
const QUOTE_TTL_MS = 5_000;

export class JupiterError extends Error {
  readonly name = "JupiterError";
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function headers(): HeadersInit {
  const key = jupiterApiKey();
  return key ? { "x-api-key": key, "content-type": "application/json" } : { "content-type": "application/json" };
}

async function request(path: string, init?: RequestInit, timeoutMs = TIMEOUT_MS) {
  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers: headers(), signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // handled by the callers
  }
  const fail = (why: string) => new JupiterError(`${path.split("?")[0]} ${why}: ${text.slice(0, 300)}`, res.status);
  return { res, body, fail };
}

async function call<T>(path: string): Promise<T> {
  const { res, body, fail } = await request(path);
  if (!res.ok) throw fail(`HTTP ${res.status}`);
  if (body === null) throw fail("invalid JSON");
  return body as T;
}

export interface OrderParams {
  inputMint: string;
  outputMint: string;
  /** Raw units of the input token. */
  amount: string;
  slippageBps: number;
  /** With a taker Jupiter builds the unsigned transaction; without one it's only a quote. */
  taker?: string;
}

const quoteCache = new Map<string, { at: number; order: Promise<JupiterOrder> }>();

export function getOrder(p: OrderParams): Promise<JupiterOrder> {
  const query = new URLSearchParams({
    inputMint: p.inputMint,
    outputMint: p.outputMint,
    amount: p.amount,
    slippageBps: String(p.slippageBps),
    // RFQ (JupiterZ) quotes need a market maker's extra signature and can't be changed: keep to on-chain routes.
    excludeRouters: "jupiterz",
    ...(p.taker ? { taker: p.taker } : {}),
  });
  const path = `/order?${query}`;
  if (p.taker) return call<JupiterOrder>(path); // built orders are never shared or reused
  const hit = quoteCache.get(path);
  if (hit && Date.now() - hit.at < QUOTE_TTL_MS) return hit.order;
  if (quoteCache.size > 500) quoteCache.clear(); // bound memory
  const order = call<JupiterOrder>(path);
  quoteCache.set(path, { at: Date.now(), order });
  order.catch(() => quoteCache.delete(path)); // don't cache failures
  return order;
}

/** An instruction as /build returns it. */
export interface BuildInstruction {
  programId: string;
  accounts: { pubkey: string; isWritable: boolean; isSigner: boolean }[];
  /** base64 */
  data: string;
}

/** Fields we use from GET /build (developers.jup.ag/docs/api-reference/swap/build): raw instructions, Metis routing only. */
export interface BuildResponse {
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  setupInstructions: BuildInstruction[];
  swapInstruction: BuildInstruction;
  cleanupInstruction: BuildInstruction | null;
  otherInstructions: BuildInstruction[];
  addressesByLookupTableAddress: Record<string, string[]> | null;
}

/**
 * GET /build with a separate fee payer. `maxBytes` budgets the bare swap so our repayment, compute limit and the fee
 * wallet's signature still fit in 1232 bytes. No SOL wrapping: we only swap USDC and xStocks.
 */
export function buildSwap(p: OrderParams & { taker: string; payer: string; maxBytes: number }): Promise<BuildResponse> {
  const query = new URLSearchParams({
    inputMint: p.inputMint,
    outputMint: p.outputMint,
    amount: p.amount,
    slippageBps: String(p.slippageBps),
    taker: p.taker,
    payer: p.payer,
    maxBytes: String(p.maxBytes),
    wrapAndUnwrapSol: "false",
  });
  return call<BuildResponse>(`/build?${query}`);
}

/** POST /execute: Jupiter lands and confirms the signed transaction. */
export interface ExecuteResponse {
  status: "Success" | "Failed";
  signature?: string;
  code?: number;
  error?: string;
  inputAmountResult?: string;
  outputAmountResult?: string;
}

/** Failed swaps come back as 400/500 with { error, code }; those are results, not exceptions. */
export async function executeOrder(signedTransaction: string, requestId: string): Promise<ExecuteResponse> {
  // Landing and confirming can take a while; give it longer than a quote.
  const { res, body, fail } = await request("/execute", { method: "POST", body: JSON.stringify({ signedTransaction, requestId }) }, 60_000);
  const result = body as ExecuteResponse | null;
  if (res.status === 429 || !result || typeof result !== "object") throw fail(`HTTP ${res.status}`);
  return res.ok ? result : { ...result, status: "Failed" };
}

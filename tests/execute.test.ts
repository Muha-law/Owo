import { afterEach, describe, expect, it, vi } from "vitest";
import built from "./fixtures/jupiter-built-tx.json";
import { fromBase64, toBase64 } from "@/lib/trade/encoding";
import { parseExecuteRequest } from "@/lib/trade/executeRequest";

/**
 * What Privy v3's useSignTransaction returns for an embedded wallet (read from the installed package):
 * { signedTransaction: Uint8Array }, the whole wire transaction with the wallet's signature filled in.
 */
function privySign(transaction: Uint8Array): { signedTransaction: Uint8Array } {
  const signed = new Uint8Array(transaction);
  signed.fill(0xab, 1, 65); // byte 0 is the signature count; the first 64-byte slot is the taker's
  return { signedTransaction: signed };
}

const clientBody = () => {
  const { signedTransaction } = privySign(fromBase64(built.transaction));
  return { asset: "nvidia", side: "buy", requestId: built.requestId, signedTransaction: toBase64(signedTransaction) };
};

describe("parseExecuteRequest", () => {
  it("accepts exactly what the client sends after a real Privy signature", async () => {
    const body = clientBody();
    expect(fromBase64(body.signedTransaction).length).toBe(fromBase64(built.transaction).length); // same wire size
    const parsed = await parseExecuteRequest(JSON.parse(JSON.stringify(body)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toMatchObject({ side: "buy", requestId: built.requestId, signedTransaction: body.signedTransaction });
  });

  it("accepts Jupiter's UUID requestIds (the bug: the pattern had lost its backslash and allowed only 'w' and '-')", async () => {
    expect((await parseExecuteRequest({ ...clientBody(), requestId: "01a23bea-285c-7310-92b5-d805bcd6afbd" })).ok).toBe(true);
  });

  it("names each bad field and its type, never the value", async () => {
    const parsed = await parseExecuteRequest({ asset: "usdc", side: "short", requestId: 7, signedTransaction: new Uint8Array(3) });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.problems.map((p) => p.split(":")[0])).toEqual(["asset", "side", "requestId", "signedTransaction"]);
      expect(parsed.problems.join(" ")).toContain("requestId: number");
    }
    const body = clientBody();
    const raw = await parseExecuteRequest({ ...body, signedTransaction: body.signedTransaction + "!" });
    expect(raw.ok).toBe(false);
    if (!raw.ok) expect(raw.problems.join(" ")).not.toContain(body.signedTransaction.slice(0, 40));
    expect(await parseExecuteRequest(null)).toEqual({ ok: false, problems: ["body: null"] });
  });
});

describe("POST /api/trade/execute", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs the failing fields server-side and returns a plain 400", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, "fetch");
    const { POST } = await import("@/app/api/trade/execute/route");
    const body = { ...clientBody(), requestId: "" };
    const res = await POST(new Request("http://localhost/api/trade/execute", { method: "POST", body: JSON.stringify(body) }));
    expect(res.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled(); // nothing reaches Jupiter
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain("[trade] execute rejected: requestId: string(0)");
    expect(line).not.toContain(body.signedTransaction.slice(0, 40));
  });
});

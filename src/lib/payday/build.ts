import { AccountRole, address, createNoopSigner } from "@solana/kit";
import { getAddMemoInstruction } from "@solana-program/memo";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { buildUserTx, type UserTx } from "@/lib/solana/userTx";
import { USDC_DECIMALS, USDC_MINT } from "@/lib/trade/config";
import { MEMO_PROGRAM } from "@/lib/withdraw/rules";
import { memoOf, rawOf, type PayRequest } from "./request";

/**
 * The payer's transaction for a request, as the Solana Pay spec lays it out (built, never signed or sent here):
 * the recipient's USDC account (created if missing, paid by the payer), then the memo, then `transferChecked` last
 * with the reference as a read-only, non-signer key.
 */
export async function buildPayment(r: PayRequest, payer: string): Promise<UserTx> {
  const mint = address(USDC_MINT);
  const owner = address(r.wallet);
  const signer = createNoopSigner(address(payer));
  const [[source], [destination]] = await Promise.all([
    findAssociatedTokenPda({ owner: address(payer), mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
  ]);
  const transfer = getTransferCheckedInstruction({ source, mint, destination, authority: signer, amount: rawOf(r.cents), decimals: USDC_DECIMALS });
  return buildUserTx(
    payer,
    [
      getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: destination, owner, mint }),
      // The classic SPL Memo program (the package now defaults to a newer one some wallets and parsers don't know).
      getAddMemoInstruction({ memo: memoOf(r.id) }, { programAddress: address(MEMO_PROGRAM) }),
      { ...transfer, accounts: [...transfer.accounts, { address: address(r.reference), role: AccountRole.READONLY }] },
    ],
    [source, destination],
    "pay"
  );
}

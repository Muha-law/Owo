/** Every way a withdraw can end other than success, in the words users see. Raw errors only go to the server log. */
export type WithdrawErrorKind =
  | "rejected"
  | "insufficient_funds"
  | "insufficient_sol"
  | "invalid_recipient"
  | "split_accounts"
  | "expired"
  | "busy"
  | "withdraw_limited"
  | "unknown";

export const WITHDRAW_ERROR_COPY: Record<WithdrawErrorKind, { title: string; body: string }> = {
  rejected: { title: "You cancelled", body: "The request was declined in your wallet. Nothing was sent." },
  insufficient_funds: { title: "Not enough USDC", body: "Your balance is too low for this amount now. Check it and try a smaller amount." },
  insufficient_sol: { title: "Not enough SOL for fees", body: "You need a little SOL for network fees. Add some on Add money." },
  invalid_recipient: {
    title: "This address can't receive USDC",
    body: "It isn't a Solana wallet or a USDC account. Check you copied a USDC (Solana) address. Nothing was sent.",
  },
  split_accounts: {
    title: "Your USDC is split across accounts",
    body: "Part of your USDC sits in a second account we can't send from yet. Try a smaller amount. Nothing was sent.",
  },
  expired: { title: "It took too long", body: "The transfer wasn't sent in time, so nothing left your wallet. Try again." },
  busy: { title: "Too many requests", body: "We're getting a lot of requests right now. Try again in a few seconds. Nothing was sent." },
  withdraw_limited: {
    title: "Withdrawals are limited right now",
    body: "Jupiter is limiting large withdrawals right now. Try a smaller amount or wait a few hours.",
  },
  unknown: { title: "The transfer didn't go through", body: "Something went wrong before it was sent. Nothing left your wallet. Try again." },
};

/** Shown when we stopped waiting but the transfer may still land: never "nothing was sent", or people send twice. */
export const PENDING_COPY = {
  title: "Still confirming",
  body: "Solana hasn't confirmed it yet. It may still go through. Check Activity or Solscan before you try again.",
};

/** A failed simulation or preflight, from its error and logs. */
export function simulationErrorKind(err: unknown, logs: string[] | null | undefined): WithdrawErrorKind {
  const text = `${JSON.stringify(err ?? "")} ${(logs ?? []).join(" ")}`;
  if (/insufficient lamports|InsufficientFundsForFee|InsufficientFundsForRent|AccountNotFound/i.test(text)) return "insufficient_sol";
  if (/insufficient funds|"Custom":1\b|custom program error: 0x1\b/i.test(text)) return "insufficient_funds";
  if (/BlockhashNotFound|blockhash not found/i.test(text)) return "expired";
  return "unknown";
}

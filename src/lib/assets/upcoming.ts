/**
 * Nigerian stocks we'd add once tokenized versions exist on Solana. Names and exchange only: no prices, no logos
 * we don't have rights to, nothing to buy.
 */
export const UPCOMING_NGX = [
  { id: "dangote-refinery", name: "Dangote Refinery" },
  { id: "seplat-energy", name: "Seplat Energy" },
  { id: "bua-foods", name: "BUA Foods" },
] as const;

export const UPCOMING_IDS: readonly string[] = UPCOMING_NGX.map((s) => s.id);

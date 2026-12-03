const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Shape check for a base58 Solana address (32–44 chars). Safe to use in the browser. */
export function isSolanaAddress(value: string): boolean {
  return BASE58_ADDRESS.test(value);
}

/** "AbCd…WxYz" */
export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

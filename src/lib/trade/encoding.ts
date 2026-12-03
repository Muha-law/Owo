/** Wallets sign raw bytes (Privy returns { signedTransaction: Uint8Array }); Jupiter /execute takes base64. */
export const toBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
export const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

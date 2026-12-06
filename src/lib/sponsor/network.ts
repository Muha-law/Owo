import { solanaRpcUrl } from "@/lib/config/env";
import { USDC_MINT } from "@/lib/trade/config";

export interface SponsorNetwork {
  name: "devnet" | "mainnet";
  rpcUrl: string;
  /** Circle's USDC on that cluster (developers.circle.com/stablecoins/usdc-contract-addresses). */
  usdcMint: string;
  privyChain: "solana:devnet" | "solana:mainnet";
  /** SPONSOR_SWAPS=on: sponsored Jupiter swaps (/build). Off by default; /order + /execute stays the trade path. */
  swaps: boolean;
}

const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

/**
 * Where sponsored fees run, chosen by the server only (never by a request): SPONSOR_NETWORK=devnet|mainnet, and only
 * outside production builds. Production always returns null, so the app keeps the user-pays-SOL flow on mainnet until
 * the fee wallet's reserve is funded and this gate is changed on purpose.
 */
export function sponsorNetwork(env: Record<string, string | undefined> = process.env): SponsorNetwork | null {
  if (env.NODE_ENV === "production" || !env.SPONSOR_SECRET_KEY) return null;
  const swaps = env.SPONSOR_SWAPS === "on";
  if (env.SPONSOR_NETWORK === "devnet")
    return { name: "devnet", rpcUrl: "https://api.devnet.solana.com", usdcMint: DEVNET_USDC_MINT, privyChain: "solana:devnet", swaps };
  if (env.SPONSOR_NETWORK === "mainnet") return { name: "mainnet", rpcUrl: solanaRpcUrl(), usdcMint: USDC_MINT, privyChain: "solana:mainnet", swaps };
  return null;
}

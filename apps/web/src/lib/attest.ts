import "server-only";
import { Connection, Keypair } from "@solana/web3.js";

export const DEVNET_RPC = process.env.DEVNET_RPC || "https://api.devnet.solana.com";
export const devnet = () => new Connection(DEVNET_RPC, "confirmed");

/** Devnet attest authority (server-only env ATTEST_SECRET_KEY, JSON array). */
export function attester(): Keypair | null {
  const raw = process.env.ATTEST_SECRET_KEY;
  if (!raw) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}

import fs from "node:fs";
import { Connection, Keypair } from "@solana/web3.js";
import { env } from "./env.ts";

export const devnet = () => new Connection(env.devnetRpc, "confirmed");

/** Attest authority keypair: from ATTEST_SECRET_KEY (JSON array) or ATTEST_KEYPAIR_PATH. Never logged. */
export function loadAttester(): Keypair | null {
  const raw = env.attestSecretJson || (env.attestKeypairPath && fs.existsSync(env.attestKeypairPath) ? fs.readFileSync(env.attestKeypairPath, "utf8") : "");
  if (!raw) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}

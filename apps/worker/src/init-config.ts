// One-time: create the POD program Config PDA with the attest authority. Run: node src/init-config.ts
import { Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { ixInitConfig, configPda, ATTEST_AUTHORITY } from "@pod/shared/pod-program";
import { devnet, loadAttester } from "./devnet.ts";

const kp = loadAttester();
if (!kp || !kp.publicKey.equals(ATTEST_AUTHORITY)) throw new Error("attest keypair missing or mismatched");
const c = devnet();
const existing = await c.getAccountInfo(configPda());
if (existing) {
  console.log("config exists", configPda().toBase58());
  process.exit(0);
}
const sig = await sendAndConfirmTransaction(c, new Transaction().add(ixInitConfig(kp.publicKey)), [kp]);
console.log("config", configPda().toBase58(), "sig", sig);

function req(name: string, ...alts: string[]): string {
  for (const n of [name, ...alts]) {
    const v = process.env[n];
    if (v) return v;
  }
  throw new Error(`missing env ${name}`);
}
const num = (n: string, d: number) => (process.env[n] ? Number(process.env[n]) : d);

export const env = {
  cgKey: req("COINGECKO_API_KEY"),
  heliusKey: req("HELIUS_API_KEY"),
  supabaseUrl: req("SUPABASE_URL"),
  supabaseAnon: req("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY"),
  ingestSecret: req("POD_INGEST_SECRET", "GR_INGEST_SECRET"),
  port: num("PORT", 8787),
  dailyCreditCap: num("CG_DAILY_CREDIT_CAP", 25000),
  maxTracked: num("MAX_TRACKED_CURVES", 150),
  maxG5: num("MAX_G5_POOLS", 12),
  maxWatch: num("MAX_WATCH", 5),
  backfillBudget: num("BACKFILL_CREDIT_BUDGET", 30000),
  backfillEnabled: process.env.BACKFILL !== "0",
  devnetRpc: process.env.DEVNET_RPC || "https://api.devnet.solana.com",
  programId: process.env.POD_PROGRAM_ID || "",
  attestKeypairPath: process.env.ATTEST_KEYPAIR_PATH || "",
  attestSecretJson: process.env.ATTEST_SECRET_KEY || "",
  debugStall: process.env.POD_DEBUG_STALL === "1",
};

export const CG_REST = "https://pro-api.coingecko.com/api/v3";
export const CG_WS = "wss://stream.coingecko.com/v1";
export const HELIUS_RPC = () => `https://mainnet.helius-rpc.com/?api-key=${env.heliusKey}`;
export const HELIUS_WS = () => `wss://mainnet.helius-rpc.com/?api-key=${env.heliusKey}`;
export const HELIUS_ATLAS_WS = () => `wss://atlas-mainnet.helius-rpc.com/?api-key=${env.heliusKey}`;

/** Remove secrets from anything we log. */
export function scrub(s: unknown): string {
  let out = String(s);
  for (const k of [env.cgKey, env.heliusKey, env.ingestSecret]) if (k) out = out.split(k).join("***");
  return out;
}
export function log(...a: unknown[]) {
  console.log(new Date().toISOString(), ...a.map((x) => scrub(typeof x === "string" ? x : JSON.stringify(x))));
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

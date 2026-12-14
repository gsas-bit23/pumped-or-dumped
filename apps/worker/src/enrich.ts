// Token enrichment: images/metadata (Helius DAS, batched), mint/freeze authority (raw mint account),
// dev buy + first-slot snipers (Helius signatures + transactions), top holder (largest token accounts).
import { PublicKey } from "@solana/web3.js";
import { hrpc, getMultipleAccounts } from "./helius.ts";
import { log, sleep } from "./env.ts";

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH7S5N4hX5i3jWg");

export function ata(owner: string, mint: string, tokenProgram: string): string {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), new PublicKey(tokenProgram).toBuffer(), new PublicKey(mint).toBuffer()],
    ATA_PROGRAM,
  )[0].toBase58();
}
export function pumpCurvePda(mint: string): string {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("bonding-curve"), new PublicKey(mint).toBuffer()],
    new PublicKey("6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P"),
  )[0].toBase58();
}

// ---------- DAS metadata (batched every 4s, <=100 ids / call) ----------
export interface AssetMeta {
  name: string | null;
  symbol: string | null;
  image: string | null;
  cdnImage: string | null;
  tokenProgram: string | null;
}
const dasQueue = new Map<string, ((m: AssetMeta | null) => void)[]>();
export const dasStats = { requested: 0, found: 0, withImage: 0 };
let lastDasLogAt = 0;
export function requestAsset(mint: string): Promise<AssetMeta | null> {
  return new Promise((res) => {
    if (!dasQueue.has(mint)) dasQueue.set(mint, []);
    dasQueue.get(mint)!.push(res);
  });
}
export async function dasLoop(stop: () => boolean) {
  while (!stop()) {
    await sleep(4000);
    if (!dasQueue.size) continue;
    const ids = [...dasQueue.keys()].slice(0, 100);
    const cbs = ids.map((id) => dasQueue.get(id)!);
    ids.forEach((id) => dasQueue.delete(id));
    const r = await hrpc<any[]>("getAssetBatch", { ids });
    ids.forEach((id, i) => {
      const a = r?.[i];
      const meta: AssetMeta | null = a
        ? {
            name: a.content?.metadata?.name ?? null,
            symbol: a.content?.metadata?.symbol ?? null,
            image: a.content?.links?.image ?? a.content?.files?.[0]?.uri ?? null,
            cdnImage: a.content?.files?.[0]?.cdn_uri ?? null,
            tokenProgram: a.token_info?.token_program ?? null,
          }
        : null;
      dasStats.requested++;
      if (meta) dasStats.found++;
      if (meta?.image) dasStats.withImage++;
      for (const cb of cbs[i]) cb(meta);
    });
    const now = Date.now();
    if (now - lastDasLogAt >= 60_000 && dasStats.requested > 0) {
      lastDasLogAt = now;
      const pct = ((dasStats.withImage / dasStats.requested) * 100).toFixed(1);
      log("das hit rate", { requested: dasStats.requested, found: dasStats.found, withImage: dasStats.withImage, hitPct: Number(pct) });
    }
  }
}

// ---------- mint / freeze authority from the raw mint account ----------
export async function mintAuthorities(mints: string[]): Promise<Map<string, { mintAuth: string | null; freezeAuth: string | null; program: string; supply: number }>> {
  const out = new Map();
  const accs = await getMultipleAccounts(mints);
  accs.forEach((a, i) => {
    if (!a || a.data.length < 82) return;
    const d = a.data;
    const mintAuth = d.readUInt32LE(0) === 1 ? new PublicKey(d.subarray(4, 36)).toBase58() : null;
    const freezeAuth = d.readUInt32LE(46) === 1 ? new PublicKey(d.subarray(50, 82)).toBase58() : null;
    out.set(mints[i], { mintAuth, freezeAuth, program: a.owner, supply: Number(d.readBigUInt64LE(36)) });
  });
  return out;
}

// ---------- dev buy + first-slot snipers ----------
export interface LaunchStats {
  creator: string | null;
  agent: string | null; // Mayhem-mode agent wallet (received the 1B allocation), if any
  devBuyPct: number;
  sniperPct: number;
  snipers: number;
  sniperWallets: string[];
  creationSlot: number;
}
const ALLOCATION_RAW = 1e15; // Mayhem mode mints exactly 1B tokens (6 decimals) to the agent at creation
/**
 * Dev buy = tokens the creator received in the creation slot (+1), % of supply.
 * Snipers = other wallets that received tokens in the creation slot or the next slot (~first 800 ms), % of supply.
 */
export async function launchStats(mint: string, curve: string, creatorHint: string | null, supplyRaw: number): Promise<LaunchStats | null> {
  let before: string | undefined;
  let all: { signature: string; slot: number; err: unknown }[] = [];
  for (let page = 0; page < 5; page++) {
    const r = await hrpc<{ signature: string; slot: number; err: unknown }[]>("getSignaturesForAddress", [curve, { limit: 1000, before }]);
    if (!r) return null;
    all = all.concat(r);
    if (r.length < 1000) break;
    before = r[r.length - 1].signature;
    if (page === 4) return null; // too much history to find the first slot cheaply
  }
  if (!all.length) return null;
  const creationSlot = Math.min(...all.map((s) => s.slot));
  const first = all.filter((s) => s.slot <= creationSlot + 1 && !s.err).reverse().slice(0, 16);
  let creator = creatorHint;
  let dev = 0, sn = 0;
  let agent: string | null = null;
  const sniperWallets = new Set<string>();
  for (const s of first) {
    const tx = await hrpc<any>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
    if (!tx?.meta) continue;
    const payer: string | undefined = tx.transaction?.message?.accountKeys?.[0]?.pubkey;
    if (!creator && s.slot === creationSlot && payer) creator = payer;
    const delta = new Map<string, number>();
    for (const b of tx.meta.preTokenBalances ?? []) if (b.mint === mint && b.owner) delta.set(b.owner, (delta.get(b.owner) ?? 0) - Number(b.uiTokenAmount.amount));
    for (const b of tx.meta.postTokenBalances ?? []) if (b.mint === mint && b.owner) delta.set(b.owner, (delta.get(b.owner) ?? 0) + Number(b.uiTokenAmount.amount));
    for (const [owner, d] of delta) {
      if (owner === curve || d <= 0) continue;
      if (s.slot === creationSlot && d === ALLOCATION_RAW && owner !== creator) {
        agent = owner; // Mayhem allocation is a mint, not a buy
        continue;
      }
      if (owner === creator) dev += d;
      else {
        sn += d;
        sniperWallets.add(owner);
      }
    }
  }
  return { creator, agent, devBuyPct: (dev / supplyRaw) * 100, sniperPct: (sn / supplyRaw) * 100, snipers: sniperWallets.size, sniperWallets: [...sniperWallets].slice(0, 40), creationSlot };
}

/** Largest holder excluding the bonding curve's own token account (and the Mayhem agent), % of mint supply. */
export async function topHolderPct(mint: string, curve: string, tokenProgram: string | null, supplyRaw: number, agent: string | null): Promise<number | null> {
  const r = await hrpc<{ value: { address: string; amount: string }[] }>("getTokenLargestAccounts", [mint, { commitment: "confirmed" }], 15_000);
  if (!r?.value) return null;
  const excl = new Set<string>();
  for (const p of [tokenProgram ?? TOKEN_PROGRAM, TOKEN_2022, TOKEN_PROGRAM]) {
    try {
      excl.add(ata(curve, mint, p));
      if (agent) excl.add(ata(agent, mint, p));
    } catch (e) {
      log("ata err", (e as Error).message);
    }
  }
  // Current pump.fun curves keep their tokens in an account that is not always the derived ATA, so also exclude by
  // owner (verified Dec 14 2026: top account owned by the curve PDA, not at ata(curve)).
  const cand = r.value.filter((v) => !excl.has(v.address)).slice(0, 4);
  if (!cand.length) return 0;
  const infos = await hrpc<{ value: ({ data: { parsed?: { info?: { owner?: string } } } } | null)[] }>(
    "getMultipleAccounts", [cand.map((c) => c.address), { encoding: "jsonParsed", commitment: "confirmed" }], 15_000);
  if (!infos?.value) return null;
  const skip = new Set([curve, agent].filter(Boolean) as string[]);
  const rest = cand.filter((_, i) => !skip.has(infos.value[i]?.data?.parsed?.info?.owner ?? ""));
  if (!rest.length) return null;
  return (Number(rest[0].amount) / supplyRaw) * 100;
}

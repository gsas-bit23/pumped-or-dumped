// Graduation detection from two independent sources and lag measurement:
//  - Helius: curve `complete` flag (accountSubscribe on tracked curves / sweep) and pump.fun migration
//    transactions (logsSubscribe mentioning the migration authority), both timestamped on receipt.
//  - CoinGecko: G4 `launchpad_graduated` events, timestamped on receipt.
// lag_ms = CoinGecko receive time - Helius receive time (same clock, this process).
import { ingestSafe } from "./db.ts";
import { hrpc, getMultipleAccounts, heliusStd } from "./helius.ts";
import { log } from "./env.ts";
import { requestAsset, pumpCurvePda } from "./enrich.ts";
import { PUMP_MIGRATION_AUTHORITY, PUMP_PROGRAM, DBC_PROGRAM } from "@pod/shared/curve";

const LAUNCHPAD_BY_OWNER: Record<string, string> = {
  [PUMP_PROGRAM]: "pumpfun",
  [DBC_PROGRAM]: "meteora-dbc",
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: "raydium-launchlab",
};
const WSOL = "So11111111111111111111111111111111111111112";

export interface TokenFacts {
  name?: string | null;
  symbol?: string | null;
  image?: string | null;
  curve?: string | null;
  createdAt?: number | null; // ms
  devBuyPct?: number | null;
  sniperPct?: number | null;
  launchpad?: string | null;
  mayhem?: boolean | null;
  topHolderPct?: number | null;
}
interface G {
  mint: string;
  heliusAt?: number;
  heliusSrc?: string;
  cgAt?: number;
  cgT?: number;
  pool?: string | null;
  curve?: string | null;
  launchpad?: string | null;
  facts: TokenFacts;
  firstAt: number;
  imageAsked?: boolean;
}
const grads = new Map<string, G>();
let factsLookup: (mint: string) => TokenFacts | null = () => null;
let onGraduated: (mint: string, at: number) => void = () => {};
export function configureGraduations(lookup: typeof factsLookup, cb: typeof onGraduated) {
  factsLookup = lookup;
  onGraduated = cb;
}
export const gradStats = { helius: 0, cg: 0, both: 0, heliusFirst: 0, cgFirst: 0, lags: [] as number[] };
const ownerQueue = new Set<string>();

function get(mint: string): G {
  let g = grads.get(mint);
  if (!g) {
    g = { mint, facts: factsLookup(mint) ?? {}, firstAt: Date.now() };
    grads.set(mint, g);
  }
  return g;
}

export function heliusSaw(mint: string, rx: number, src: string, curve?: string) {
  const g = get(mint);
  if (g.heliusAt != null) return;
  g.heliusAt = rx;
  g.heliusSrc = src;
  g.curve ??= curve ?? g.facts.curve ?? null;
  g.launchpad ??= "pumpfun";
  gradStats.helius++;
  onGraduated(mint, rx);
  void persist(g);
}

export function cgSaw(m: { ta: string; pa: string | null; fpa: string | null; t: number; tn?: string | null; tsy?: string | null }, rx: number) {
  const g = get(m.ta);
  if (g.cgAt != null) return;
  g.cgAt = rx;
  g.cgT = m.t * 1000;
  g.pool = m.pa ?? g.pool ?? null;
  g.curve ??= m.fpa;
  if (!g.facts.name && m.tn) g.facts.name = m.tn;
  if (!g.facts.symbol && m.tsy) g.facts.symbol = m.tsy;
  gradStats.cg++;
  if (!g.launchpad && m.fpa) ownerQueue.add(m.ta);
  if (g.heliusAt == null) onGraduated(m.ta, rx);
  void persist(g);
}

/** Migration tx seen via logsSubscribe: resolve the mint from the tx token balances. */
export async function onMigrationLog(sig: string, rx: number) {
  const tx = await hrpc<any>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
  if (!tx?.meta) {
    // processed-commitment notification can precede confirmed availability; retry once
    await new Promise((r) => setTimeout(r, 3000));
    return onMigrationLogRetry(sig, rx);
  }
  return handleMigrationTx(tx, rx);
}
async function onMigrationLogRetry(sig: string, rx: number) {
  const tx = await hrpc<any>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
  if (tx?.meta) handleMigrationTx(tx, rx);
}
function handleMigrationTx(tx: any, rx: number) {
  if (tx.meta.err) return;
  // the tx also touches LP / quote / fee mints: keep only mints whose pump.fun curve PDA is an account of the tx
  const keys = new Set<string>((tx.transaction?.message?.accountKeys ?? []).map((k: { pubkey?: string } | string) => (typeof k === "string" ? k : k.pubkey)));
  const mints = new Set<string>();
  for (const b of [...(tx.meta.postTokenBalances ?? []), ...(tx.meta.preTokenBalances ?? [])]) if (b.mint !== WSOL) mints.add(b.mint);
  for (const mint of mints) {
    let curve: string;
    try {
      curve = pumpCurvePda(mint);
    } catch {
      continue;
    }
    if (keys.has(curve)) heliusSaw(mint, rx, "migration", curve);
  }
}

export function startMigrationWatch() {
  heliusStd.subscribe(
    "logs:migration",
    "logsSubscribe",
    [{ mentions: [PUMP_MIGRATION_AUTHORITY] }, { commitment: "processed" }],
    "logsUnsubscribe",
    (res, rx) => {
      const v = res?.value;
      if (!v || v.err) return;
      if (!(v.logs as string[]).some((l) => /Instruction: Migrate/i.test(l))) return;
      onMigrationLog(v.signature, rx).catch((e) => log("migration log err", e.message));
    },
  );
}

async function persist(g: G) {
  const f = { ...(factsLookup(g.mint) ?? {}), ...stripNull(g.facts) };
  g.facts = f;
  if (!f.image && !g.imageAsked) {
    g.imageAsked = true;
    requestAsset(g.mint).then((a) => {
      if (a?.image) {
        g.facts.image = a.image;
        if (!g.facts.name) g.facts.name = a.name;
        if (!g.facts.symbol) g.facts.symbol = a.symbol;
        void persist(g);
      }
    });
  }
  const gradAt = g.heliusAt ?? g.cgT ?? g.cgAt!;
  const both = g.heliusAt != null && g.cgAt != null;
  const lag = both ? g.cgAt! - g.heliusAt! : null;
  const row: Record<string, unknown> = {
    mint: g.mint,
    launchpad: g.launchpad ?? f.launchpad ?? "unknown",
    name: f.name ?? null,
    symbol: f.symbol ?? null,
    image: f.image ?? null,
    curve: g.curve ?? f.curve ?? null,
    pool: g.pool ?? null,
    created_at: f.createdAt ? new Date(f.createdAt).toISOString() : null,
    graduated_at: new Date(gradAt).toISOString(),
    helius_at: g.heliusAt ? new Date(g.heliusAt).toISOString() : null,
    helius_src: g.heliusSrc ?? null,
    cg_at: g.cgAt ? new Date(g.cgAt).toISOString() : null,
    cg_t: g.cgT ? new Date(g.cgT).toISOString() : null,
    lag_ms: lag,
    first_source: g.heliusAt != null && (g.cgAt == null || g.heliusAt <= g.cgAt) ? "helius" : "coingecko",
    ttg_s: f.createdAt ? Math.round((gradAt - f.createdAt) / 1000) : null,
    dev_buy_pct: f.devBuyPct ?? null,
    sniper_pct: f.sniperPct ?? null,
    mayhem: f.mayhem ?? null,
    top_holder_pct: f.topHolderPct ?? null,
    source: "live",
    next_check_at: new Date(gradAt + 6 * 60_000).toISOString(),
    updated_at: new Date().toISOString(),
  };
  await ingestSafe("pod_graduations", [row], "mint");
  if (both && lag != null) {
    gradStats.both++;
    if (lag >= 0) gradStats.heliusFirst++;
    else gradStats.cgFirst++;
    gradStats.lags.push(lag);
    if (gradStats.lags.length > 2000) gradStats.lags.shift();
    await ingestSafe(
      "pod_latency",
      [{ kind: "graduation", mint: g.mint, ref: g.mint, helius_at: row.helius_at, cg_at: row.cg_at, lag_ms: lag }],
      "kind,ref",
    );
  }
}
function stripNull<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<T>;
}

/** Periodic: label launchpads of CoinGecko-only graduations by the owner program of the launchpad pool. */
export async function labelLaunchpads() {
  const mints = [...ownerQueue].slice(0, 100);
  if (!mints.length) return;
  mints.forEach((m) => ownerQueue.delete(m));
  const curves = mints.map((m) => grads.get(m)?.curve).filter(Boolean) as string[];
  const accs = await getMultipleAccounts(curves);
  let i = 0;
  for (const m of mints) {
    const g = grads.get(m);
    if (!g?.curve) continue;
    const a = accs[i++];
    if (!a) continue;
    g.launchpad = LAUNCHPAD_BY_OWNER[a.owner] ?? "other:" + a.owner.slice(0, 6);
    await persist(g);
  }
}

/** Forget graduations older than 3h (they are in the DB). */
export function gcGraduations() {
  const cut = Date.now() - 3 * 3600_000;
  for (const [k, g] of grads) if (g.firstAt < cut) grads.delete(k);
}
export function recentGraduation(mint: string) {
  return grads.get(mint);
}

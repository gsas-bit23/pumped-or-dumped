// On-demand streams: while someone views /t/[mint], the web app upserts pod_watch (TTL). The worker streams
// CoinGecko G2 trades + G3 1s candles for at most MAX_WATCH pools, and Helius transactionSubscribe on the same
// pools to measure how far CoinGecko trades trail the chain.
import { channelAllowed } from "@pod/shared/budget";
import { env, log } from "./env.ts";
import { select, ingestSafe } from "./db.ts";
import { heliusAtlas } from "./helius.ts";
import { level } from "./usage.ts";
import type { CgSocket } from "./cg-ws.ts";

const poolMint = new Map<string, string>();
let trades: Record<string, unknown>[] = [];
const candles = new Map<string, Record<string, unknown>>();
const heliusSeen = new Map<string, number>(); // signature -> rx
const lastLatencyAt = new Map<string, number>();
let latency: Record<string, unknown>[] = [];
export const watchStats = { pools: 0, trades: 0, candles: 0, matched: 0, lags: [] as number[] };

export async function syncWatch(cgws: CgSocket) {
  let rows: { mint: string; pool: string | null }[] = [];
  try {
    rows = await select(`pod_watch?expires_at=gt.${new Date().toISOString()}&pool=not.is.null&order=requested_at.desc&limit=${env.maxWatch}&select=mint,pool`);
  } catch (e) {
    log("watch poll failed", (e as Error).message);
    return;
  }
  const allowed2 = channelAllowed("G2", level());
  const allowed3 = channelAllowed("G3", level());
  poolMint.clear();
  for (const r of rows) if (r.pool) poolMint.set(r.pool, r.mint);
  const pools = [...poolMint.keys()];
  watchStats.pools = pools.length;
  cgws.setPools("G2", allowed2 ? pools : []);
  cgws.setPools("G3", allowed3 ? pools : []);
  // Helius side of the trade-latency race (signatures only, processed commitment)
  for (const k of heliusAtlas.keys()) if (!poolMint.has(k.slice(3))) heliusAtlas.unsubscribe(k);
  for (const p of allowed2 ? pools : []) {
    heliusAtlas.subscribe(
      "tx:" + p,
      "transactionSubscribe",
      [{ accountInclude: [p], failed: false }, { commitment: "processed", encoding: "base64", transactionDetails: "signatures", maxSupportedTransactionVersion: 1 }],
      "transactionUnsubscribe",
      (res, rx) => {
        const sig = res?.signature;
        if (sig && !heliusSeen.has(sig)) heliusSeen.set(sig, rx);
      },
    );
  }
}

export function onTrade(m: any, rx: number) {
  const mint = poolMint.get(m.pa);
  if (!mint) return;
  watchStats.trades++;
  trades.push({
    tx: m.tx, pool: m.pa, mint, t: new Date(m.t).toISOString(), side: m.ty === "b" ? "buy" : "sell",
    amount: m.to ?? null, quote: m.toq ?? null, usd: m.vo ?? null, price_usd: m.pu ?? null, wallet: m.txf ?? null,
    rx_at: new Date(rx).toISOString(),
  });
  const h = heliusSeen.get(m.tx);
  if (h != null) {
    watchStats.matched++;
    const lag = rx - h;
    watchStats.lags.push(lag);
    if (watchStats.lags.length > 2000) watchStats.lags.shift();
    // store at most one sample per pool per 5 s to keep the table small
    if (rx - (lastLatencyAt.get(m.pa) ?? 0) > 5000) {
      lastLatencyAt.set(m.pa, rx);
      latency.push({ kind: "trade", mint, ref: m.tx, helius_at: new Date(h).toISOString(), cg_at: new Date(rx).toISOString(), lag_ms: lag });
    }
  }
}

export function onCandle(m: any) {
  if (!poolMint.has(m.pa)) return;
  watchStats.candles++;
  candles.set(`${m.pa}:${m.i}:${m.t}`, { pool: m.pa, i: m.i, t: m.t, o: m.o, h: m.h, l: m.l, c: m.c, v: m.v, updated_at: new Date().toISOString() });
}

export async function flushWatch() {
  // one tx can carry several swaps on the same pool: keep the last per (tx, pool)
  const tr = [...new Map(trades.map((t) => [`${t.tx}:${t.pool}`, t])).values()];
  trades = [];
  const cs = [...candles.values()];
  candles.clear();
  const lt = [...new Map(latency.map((x) => [`${x.kind}:${x.ref}`, x])).values()];
  latency = [];
  await Promise.all([
    ingestSafe("pod_trades", tr, "tx,pool"),
    ingestSafe("pod_candles", cs, "pool,i,t"),
    ingestSafe("pod_latency", lt, "kind,ref"),
  ]);
  const cut = Date.now() - 120_000;
  for (const [k, v] of heliusSeen) if (v < cut) heliusSeen.delete(k);
}

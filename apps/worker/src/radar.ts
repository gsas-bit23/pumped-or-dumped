// The live race: every pump.fun launch from CoinGecko G4 becomes a candidate; candidate curves are swept with
// getMultipleAccounts; the most promising MAX_TRACKED curves get a Helius accountSubscribe (push updates).
import { parsePumpCurve, progressPct, priceSol, solRaised, quoteRaised, velocityPctPerMin, etaSeconds, PUMP_PROGRAM, DBC_PROGRAM, type Sample } from "@pod/shared/curve";
import { channelAllowed } from "@pod/shared/budget";
import { env, log } from "./env.ts";
import { getMultipleAccounts, heliusStd, hrpc } from "./helius.ts";
import { ingestSafe } from "./db.ts";
import { requestAsset, mintAuthorities, launchStats, topHolderPct } from "./enrich.ts";
import { heliusSaw, type TokenFacts } from "./graduations.ts";
import { level } from "./usage.ts";
import type { CgSocket } from "./cg-ws.ts";
import { cg } from "./cg-rest.ts";

export interface Tok {
  mint: string;
  curve: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  createdAt: number;
  seenAt: number;
  launchpad: string | null;
  progress: number;
  sol: number | null;
  /** quote asset symbol (SOL, WETH, ...) and amount raised in it; null = unknown quote mint */
  quote: string | null;
  raised: number | null;
  price: number | null;
  samples: Sample[];
  velocity: number | null;
  eta: number | null;
  complete: boolean;
  creator: string | null;
  mayhem: boolean;
  agent: string | null;
  supplyRaw: number;
  tokenProgram: string | null;
  stored: boolean;
  dirty: boolean;
  lastTickAt: number;
  lastTickP: number;
  tracked: boolean;
  status: "curve" | "graduated" | "dead";
  mintAuth?: string | null;
  freezeAuth?: string | null;
  authChecked: boolean;
  devBuyPct: number | null;
  sniperPct: number | null;
  snipers: number | null;
  sniperWallets: string[] | null;
  launchState: 0 | 1 | 2;
  topHolderPct: number | null;
  topAt: number;
  g5: { b: number; s: number; by: number; sl: number; bvo: number; svo: number; t: number } | null;
  buyers24: number | null;
  sellers24: number | null;
  poolAt: number;
  graduatedAt: number | null;
  lastChangeAt: number;
  lastSweepAt: number;
}

export const toks = new Map<string, Tok>();
const byCurve = new Map<string, string>();
export const radarStats = { launches: 0, sweeps: 0, sweepAccounts: 0, curveUpdates: 0, startedAt: Date.now() };
const launchTimes: number[] = [];

const STORE_MIN_PROGRESS = 3; // % before a token is written to the database
const FRESH_WINDOW_MS = 5 * 60_000;

export function facts(mint: string): TokenFacts | null {
  const t = toks.get(mint);
  if (!t) return null;
  return { name: t.name, symbol: t.symbol, image: t.image, curve: t.curve, createdAt: t.createdAt, devBuyPct: t.devBuyPct, sniperPct: t.sniperPct, launchpad: t.launchpad, mayhem: t.mayhem, topHolderPct: t.topHolderPct };
}

export function onLaunch(m: { ta: string; pa: string | null; tn?: string | null; tsy?: string | null; t: number }, rx: number) {
  if (!m.pa || toks.has(m.ta)) return;
  radarStats.launches++;
  launchTimes.push(rx);
  const t: Tok = {
    mint: m.ta, curve: m.pa, name: m.tn ?? null, symbol: m.tsy ?? null, image: null,
    createdAt: m.t * 1000, seenAt: rx, launchpad: null, progress: 0, sol: 0, quote: "SOL", raised: 0, price: 0, samples: [],
    velocity: null, eta: null, complete: false, creator: null, mayhem: false, agent: null, supplyRaw: 0, tokenProgram: null, stored: false, dirty: false,
    lastTickAt: 0, lastTickP: -1, tracked: false, status: "curve", authChecked: false,
    devBuyPct: null, sniperPct: null, snipers: null, sniperWallets: null, launchState: 0, topHolderPct: null, topAt: 0, g5: null,
    buyers24: null, sellers24: null, poolAt: 0, graduatedAt: null, lastChangeAt: rx, lastSweepAt: 0,
  };
  toks.set(t.mint, t);
  byCurve.set(t.curve, t.mint);
  // creator-uploaded logo, fetched the moment the token appears (batched DAS getAssetBatch)
  requestAsset(t.mint).then((a) => {
    if (!a) return;
    t.image = a.image;
    t.tokenProgram = a.tokenProgram;
    if (!t.name && a.name) t.name = a.name;
    if (!t.symbol && a.symbol) t.symbol = a.symbol;
    if (t.stored) t.dirty = true;
  });
}

// Quote assets other than the well-known ones (curves can be quoted in WETH, xStocks, even other memecoins):
// decimals from the mint account, symbol from DAS. Resolved once per mint, then cached.
const quoteMeta = new Map<string, { symbol: string; decimals: number } | "pending">();
function quoteLookup(mint: string) {
  const m = quoteMeta.get(mint);
  if (m && m !== "pending") return m;
  if (!m) {
    quoteMeta.set(mint, "pending");
    Promise.all([
      hrpc<{ value: { data: { parsed?: { info?: { decimals?: number } } } } | null }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]),
      requestAsset(mint),
    ])
      .then(([acc, meta]) => {
        const d = acc?.value?.data?.parsed?.info?.decimals;
        if (typeof d !== "number") return void quoteMeta.delete(mint);
        quoteMeta.set(mint, { symbol: (meta?.symbol || `${mint.slice(0, 4)}…`).trim().slice(0, 12), decimals: d });
      })
      .catch(() => quoteMeta.delete(mint));
  }
  return null;
}

function applyCurve(t: Tok, data: Buffer, rx: number, src: "push" | "sweep") {
  const c = parsePumpCurve(data);
  if (!c) return;
  const p = progressPct(c);
  if (t.creator == null && c.creator) t.creator = c.creator;
  t.mayhem = c.mayhem;
  if (p !== t.progress || t.samples.length === 0) {
    t.lastChangeAt = rx;
    t.samples.push({ t: rx, p });
    if (t.samples.length > 400) t.samples.splice(0, t.samples.length - 400);
  }
  t.progress = p;
  t.sol = solRaised(c);
  const q = quoteRaised(c, quoteLookup);
  t.quote = q?.symbol ?? null;
  t.raised = q?.amount ?? null;
  // spot price from virtual reserves is in quote units: only meaningful as "SOL" for SOL-quoted curves
  t.price = t.sol == null ? null : priceSol(c);
  t.velocity = velocityPctPerMin(t.samples, rx, 120_000, 8_000);
  t.eta = etaSeconds(p, t.velocity);
  if (p >= STORE_MIN_PROGRESS && !t.stored) {
    t.stored = true;
  }
  if (t.stored) t.dirty = true;
  if (c.complete && !t.complete) {
    t.complete = true;
    t.status = "graduated";
    t.graduatedAt = rx;
    t.dirty = true;
    t.stored = true;
    heliusSaw(t.mint, rx, src === "push" ? "curve" : "curve-poll", t.curve);
  }
}

export function markGraduated(mint: string, at: number) {
  const t = toks.get(mint);
  if (!t) return;
  if (t.status !== "graduated") {
    t.status = "graduated";
    t.graduatedAt = at;
    t.progress = 100;
    t.dirty = true;
    t.stored = true;
  }
}

/** Sweep candidate curves not under push subscription. */
export async function sweep() {
  const now = Date.now();
  const cands: Tok[] = [];
  for (const t of toks.values()) {
    if (t.status !== "curve" || t.tracked) continue;
    const age = now - t.createdAt;
    if (t.launchpad && t.launchpad !== "pumpfun") continue;
    const fresh = age < FRESH_WINDOW_MS;
    // revisit rhythm: fresh tokens every sweep, warm ones every 30s, older slow ones every 2 min
    const every = fresh ? 0 : t.progress >= 20 ? 30_000 : 120_000;
    if (now - t.lastSweepAt >= every) cands.push(t);
  }
  if (!cands.length) return;
  radarStats.sweeps++;
  radarStats.sweepAccounts += cands.length;
  const accs = await getMultipleAccounts(cands.map((t) => t.curve));
  const rx = Date.now();
  cands.forEach((t, i) => {
    t.lastSweepAt = rx;
    const a = accs[i];
    if (!a) return;
    if (!t.launchpad) t.launchpad = a.owner === PUMP_PROGRAM ? "pumpfun" : a.owner === DBC_PROGRAM ? "meteora-dbc" : "other";
    if (t.launchpad !== "pumpfun") return;
    applyCurve(t, a.data, rx, "sweep");
  });
}

/** Drop dead candidates from memory. */
export function gc() {
  const now = Date.now();
  for (const [k, t] of toks) {
    const age = now - t.createdAt;
    const idle = now - t.lastChangeAt;
    const dead =
      (t.launchpad && t.launchpad !== "pumpfun" && age > 60_000) ||
      (age > FRESH_WINDOW_MS && t.progress < STORE_MIN_PROGRESS && !t.tracked) ||
      (t.status === "curve" && idle > 45 * 60_000 && !t.tracked) ||
      (t.status === "graduated" && now - (t.graduatedAt ?? now) > 30 * 60_000);
    if (t.status === "dead") {
      if (!t.dirty) {
        toks.delete(k);
        byCurve.delete(t.curve);
      }
      continue;
    }
    if (dead) {
      if (t.tracked) continue;
      if (t.stored && t.status === "curve") {
        t.status = "dead";
        t.dirty = true;
        continue; // flushed once more as dead, removed next round
      }
      if (t.dirty) continue;
      toks.delete(k);
      byCurve.delete(t.curve);
    }
  }
  while (launchTimes.length && launchTimes[0] < now - 3600_000) launchTimes.shift();
}

function rankKey(t: Tok): number {
  const fresh = Date.now() - t.lastChangeAt < 10 * 60_000;
  if (!fresh) return 1e9 - t.progress;
  if (t.eta != null && t.eta < 4 * 3600 && t.progress > 5) return t.eta;
  return 1e7 + (100 - t.progress) * 1000;
}
export function ranked(): Tok[] {
  return [...toks.values()].filter((t) => t.status === "curve" && t.launchpad === "pumpfun" && t.progress > 0).sort((a, b) => rankKey(a) - rankKey(b));
}

/** Keep push subscriptions on the top-N curves. */
export function retrack() {
  const want = new Set(ranked().slice(0, env.maxTracked).map((t) => t.mint));
  for (const t of toks.values()) {
    if (t.tracked && (!want.has(t.mint) || t.status !== "curve")) {
      // keep graduated ones a little so the dive animation has fresh data, then drop
      if (t.status === "graduated" && Date.now() - (t.graduatedAt ?? 0) < 20_000) continue;
      heliusStd.unsubscribe("acct:" + t.curve);
      t.tracked = false;
      t.dirty = t.stored || t.dirty;
    }
  }
  for (const mint of want) {
    const t = toks.get(mint)!;
    if (t.tracked) continue;
    t.tracked = true;
    t.stored = true;
    t.dirty = true;
    heliusStd.subscribe(
      "acct:" + t.curve,
      "accountSubscribe",
      [t.curve, { encoding: "base64", commitment: "processed" }],
      "accountUnsubscribe",
      (res, rx) => {
        radarStats.curveUpdates++;
        const d = res?.value?.data;
        if (Array.isArray(d)) applyCurve(t, Buffer.from(d[0], "base64"), rx, "push");
      },
    );
  }
}

/** Lanes shown on the race track. */
export function lanes(n = 12): Tok[] {
  const now = Date.now();
  const justGrad = [...toks.values()].filter((t) => t.status === "graduated" && t.graduatedAt && now - t.graduatedAt < 25_000 && t.tracked !== undefined && t.samples.length);
  return [...justGrad, ...ranked()].slice(0, n);
}

/** G5 pool stats for the lanes (capped, dropped by the kill-switch). */
export function syncG5(cgws: CgSocket) {
  const allow = channelAllowed("G5", level());
  cgws.setPools("G5", allow ? lanes(env.maxG5).filter((t) => t.status === "curve").map((t) => t.curve) : []);
}
export function onPoolStats(m: any) {
  const mint = byCurve.get(m.pa);
  const t = mint ? toks.get(mint) : undefined;
  if (!t || !m.m5) return;
  t.g5 = { b: m.m5.b, s: m.m5.s, by: m.m5.by, sl: m.m5.sl, bvo: m.m5.bvo, svo: m.m5.svo, t: (m.t ?? Date.now() / 1000) * 1000 };
  t.dirty = t.stored || t.dirty;
}

/** Enrichment pass for stored tokens: authorities (batched), dev/snipers (queued), top holder + CG pool stats for lanes. */
let enrichBusy = false;
export async function enrichPass() {
  if (enrichBusy) return;
  enrichBusy = true;
  try {
    const needAuth = [...toks.values()].filter((t) => t.stored && !t.authChecked).slice(0, 100);
    if (needAuth.length) {
      const m = await mintAuthorities(needAuth.map((t) => t.mint));
      for (const t of needAuth) {
        const a = m.get(t.mint);
        t.authChecked = true;
        if (a) {
          t.mintAuth = a.mintAuth;
          t.freezeAuth = a.freezeAuth;
          t.tokenProgram ??= a.program;
          t.supplyRaw = a.supply;
          t.dirty = true;
        }
      }
    }
    const lane = lanes(12);
    const launchQ = [...lane, ...[...toks.values()].filter((t) => t.stored)].filter((t) => t.launchState === 0 && t.supplyRaw > 0).slice(0, 4);
    await Promise.all(
      launchQ.map(async (t) => {
        t.launchState = 1;
        const s = await launchStats(t.mint, t.curve, t.creator, t.supplyRaw).catch(() => null);
        t.launchState = 2;
        if (s) {
          t.devBuyPct = round(s.devBuyPct);
          t.sniperPct = round(s.sniperPct);
          t.snipers = s.snipers;
          t.sniperWallets = s.sniperWallets;
          t.creator ??= s.creator;
          t.agent = s.agent;
          t.dirty = true;
        }
      }),
    );
    const now = Date.now();
    const topQ = lane.filter((t) => t.status === "curve" && t.supplyRaw > 0 && t.launchState === 2 && now - t.topAt > 90_000).slice(0, 3);
    for (const t of topQ) {
      t.topAt = now;
      const v = await topHolderPct(t.mint, t.curve, t.tokenProgram, t.supplyRaw, t.agent).catch(() => null);
      if (v != null) {
        t.topHolderPct = round(v);
        t.dirty = true;
      }
    }
    // CoinGecko pool data for the lanes' curve pools: 24h unique buyers/sellers (30 pools per credit)
    const poolQ = lane.filter((t) => now - t.poolAt > 60_000);
    if (poolQ.length >= 1 && channelAllowed("G5", level())) {
      const r = await cg<any>(`/onchain/networks/solana/pools/multi/${poolQ.map((t) => t.curve).join(",")}`, "pools_multi:lanes");
      for (const t of poolQ) t.poolAt = now;
      for (const p of r?.data ?? []) {
        const mint = byCurve.get(p.attributes?.address);
        const t = mint ? toks.get(mint) : undefined;
        const h24 = p.attributes?.transactions?.h24;
        if (t && h24) {
          t.buyers24 = h24.buyers ?? null;
          t.sellers24 = h24.sellers ?? null;
          t.dirty = true;
        }
      }
    }
  } finally {
    enrichBusy = false;
  }
}
const round = (v: number) => Math.round(v * 100) / 100;
const roundN = (v: number | null) => (v == null ? null : round(v));
/** quote amounts like 0.0095 WBTC need more than 2 decimals */
const sig = (v: number | null) => (v == null ? null : Number(v.toPrecision(4)));

function row(t: Tok): Record<string, unknown> {
  return {
    mint: t.mint, launchpad: t.launchpad ?? "pumpfun", curve: t.curve, name: t.name, symbol: t.symbol, image: t.image,
    created_at: new Date(t.createdAt).toISOString(), seen_at: new Date(t.seenAt).toISOString(), creator: t.creator,
    dev_buy_pct: t.devBuyPct, sniper_pct: t.sniperPct, snipers: t.snipers, sniper_wallets: t.sniperWallets,
    mint_auth: t.mintAuth ?? null, freeze_auth: t.freezeAuth ?? null, enriched: t.authChecked && t.launchState === 2,
    progress: round(t.progress), sol_raised: roundN(t.sol), quote_symbol: t.quote, quote_raised: sig(t.raised), price_sol: t.price, velocity: t.velocity == null ? null : round(t.velocity),
    eta_s: t.eta, status: t.status, tracked: t.tracked, mayhem: t.mayhem, top_holder_pct: t.topHolderPct, buyers_24h: t.buyers24, sellers_24h: t.sellers24,
    graduated_at: t.graduatedAt ? new Date(t.graduatedAt).toISOString() : null,
    buys_m5: t.g5?.b ?? null, sells_m5: t.g5?.s ?? null, buyers_m5: t.g5?.by ?? null, sellers_m5: t.g5?.sl ?? null,
    bvol_m5: t.g5?.bvo ?? null, svol_m5: t.g5?.svo ?? null, stats_at: t.g5 ? new Date(t.g5.t).toISOString() : null,
    updated_at: new Date().toISOString(),
  };
}

export async function flushTokens() {
  const dirty = [...toks.values()].filter((t) => t.dirty && t.stored);
  if (!dirty.length) return;
  dirty.forEach((t) => (t.dirty = false));
  const ok = await ingestSafe("pod_tokens", dirty.map(row), "mint");
  if (!ok) dirty.forEach((t) => (t.dirty = true));
  // progress ticks, at most one per 20s per token
  const now = Date.now();
  const ticks = dirty
    .filter((t) => (now - t.lastTickAt >= 20_000 && Math.abs(t.progress - t.lastTickP) >= 0.05) || (t.complete && t.lastTickP < 100))
    .map((t) => {
      t.lastTickAt = now;
      t.lastTickP = t.progress;
      return { mint: t.mint, t: new Date(now).toISOString(), progress: round(t.progress), sol: roundN(t.sol) };
    });
  await ingestSafe("pod_curve_ticks", ticks, "mint,t");
}

/** Let velocity decay when a curve stops moving: add a "still here" sample every 5s and recompute. */
export function refreshVelocities() {
  const now = Date.now();
  for (const t of toks.values()) {
    if (t.status !== "curve" || !t.samples.length) continue;
    const last = t.samples[t.samples.length - 1];
    if (now - last.t < 5000) continue;
    if (!t.tracked && now - t.lastSweepAt > 60_000) continue; // no fresh observation: keep what we measured
    t.samples.push({ t: now, p: t.progress });
    if (t.samples.length > 400) t.samples.splice(0, t.samples.length - 400);
    const v = velocityPctPerMin(t.samples, now, 120_000, 8_000);
    const e = etaSeconds(t.progress, v);
    if (v !== t.velocity || e !== t.eta) {
      t.velocity = v;
      t.eta = e;
      if (t.stored) t.dirty = true;
    }
  }
}

export function frame(solUsd: number | null, extra: Record<string, unknown>) {
  refreshVelocities();
  const now = Date.now();
  while (launchTimes.length && launchTimes[0] < now - 3600_000) launchTimes.shift();
  return {
    t: now,
    solUsd,
    lanes: lanes(12).map((t) => ({
      m: t.mint, s: t.symbol, n: t.name, img: t.image, p: round(t.progress), v: t.velocity == null ? null : round(t.velocity), e: t.eta,
      a: t.createdAt, sol: roundN(t.sol), q: t.quote, qr: sig(t.raised), px: t.price, g: t.status === "graduated", ga: t.graduatedAt,
      dev: t.devBuyPct, snp: t.sniperPct, sn: t.snipers, top: t.topHolderPct, ma: t.authChecked ? t.mintAuth != null : null,
      fa: t.authChecked ? t.freezeAuth != null : null, mh: t.mayhem, b5: t.g5?.by ?? null, s5: t.g5?.sl ?? null, b24: t.buyers24, s24: t.sellers24,
      spark: t.samples.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 24)) === 0).slice(-24).map((x) => round(x.p)),
    })),
    stats: {
      launches1h: launchTimes.length,
      candidates: [...toks.values()].filter((t) => t.status === "curve").length,
      tracked: [...toks.values()].filter((t) => t.tracked).length,
      ...extra,
    },
  };
}

export async function publishFrame(f: unknown) {
  await ingestSafe("pod_radar", [{ id: "race", frame: f, updated_at: new Date().toISOString() }], "id");
}

export { log };

// Survival study: post-graduation performance from CoinGecko OHLCV (REST), for live-observed graduations and a
// budgeted backfill of recent pump.fun graduates (PumpSwap pools found with the CoinGecko pool megafilter and
// verified on-chain: the pump.fun bonding curve PDA of the base mint must exist and be `complete`).
import { verdict } from "@pod/shared/rules";
import { parsePumpCurve, PUMP_PROGRAM } from "@pod/shared/curve";
import { cg } from "./cg-rest.ts";
import { select, ingestSafe, kvGet, kvSet } from "./db.ts";
import { env, log, sleep } from "./env.ts";
import { getMultipleAccounts } from "./helius.ts";
import { pumpCurvePda, requestAsset } from "./enrich.ts";
import { level } from "./usage.ts";

export const studyStats = { checks: 0, stage: [0, 0, 0, 0, 0], noData: 0, backfill: { credits: 0, added: 0, hour: 0, done: false } as Record<string, unknown> };

type Candle = [number, number, number, number, number, number]; // t,o,h,l,c,v
interface GradRow {
  mint: string;
  pool: string | null;
  curve: string | null;
  graduated_at: string;
  stage: number;
  tries: number;
  p0: number | null;
}

export async function ohlcv(pool: string, agg: 1 | 5 | 15, beforeTs: number, limit: number, key: string): Promise<Candle[] | null> {
  const r = await cg<any>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/minute?aggregate=${agg}&before_timestamp=${beforeTs}&limit=${limit}&currency=usd&token=base`,
    key,
  );
  if (!r) return null;
  const list: Candle[] = r?.data?.attributes?.ohlcv_list ?? [];
  return [...list].sort((a, b) => a[0] - b[0]);
}

/** Close of the last candle that ended at or before ts (carry-forward: no candle = no trades = unchanged). */
export function priceAt(c: Candle[], ts: number, aggS: number): number | null {
  let p: number | null = null;
  for (const x of c) if (x[0] + aggS <= ts) p = x[4];
  return p;
}
/** Entry price: open of the first candle starting at/after the graduation minute (within 15 min). */
export function entryPrice(c: Candle[], gradTs: number): number | null {
  const g0 = Math.floor(gradTs / 60) * 60;
  const first = c.find((x) => x[0] >= g0);
  if (!first || first[0] > gradTs + 15 * 60) return null;
  return first[1];
}
export function window(c: Candle[], from: number, to: number, p0: number) {
  const w = c.filter((x) => x[0] >= from && x[0] < to);
  if (!w.length) return { peak: null, mdd: null };
  return { peak: Math.max(...w.map((x) => x[2])) / p0 - 1, mdd: Math.min(...w.map((x) => x[3])) / p0 - 1 };
}
const r4 = (v: number | null) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10000) / 10000);

async function findPool(mint: string): Promise<string | null> {
  const r = await cg<any>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, "token_pools:study");
  const pools: any[] = r?.data ?? [];
  const pick = pools.find((p) => /pump/i.test(p.relationships?.dex?.data?.id ?? "") && !/pump-fun|pumpfun$/i.test(p.relationships?.dex?.data?.id ?? "")) ?? null;
  return pick?.attributes?.address ?? null;
}

async function stage0(rows: GradRow[]) {
  for (const r of rows) if (!r.pool) r.pool = await findPool(r.mint);
  const addrs = [...new Set(rows.flatMap((r) => [r.pool, r.curve]).filter(Boolean) as string[])];
  const info = new Map<string, any>();
  for (let i = 0; i < addrs.length; i += 30) {
    const res = await cg<any>(`/onchain/networks/solana/pools/multi/${addrs.slice(i, i + 30).join(",")}`, "pools_multi:study");
    for (const p of res?.data ?? []) info.set(p.attributes.address, p.attributes);
  }
  const now = Date.now();
  // early read: p0 and +5m from 1m candles (the verdict still waits for +1h)
  const early = new Map<string, { p0: number | null; ret5: number | null }>();
  for (const r of rows) {
    if (!r.pool) continue;
    const g = Math.floor(Date.parse(r.graduated_at) / 1000);
    if (now / 1000 < g + 300) continue;
    const c = await ohlcv(r.pool, 1, g + 420, 10, "ohlcv:study5m");
    const p0 = c ? entryPrice(c, g) : null;
    const p5 = c && p0 ? priceAt(c, g + 300, 60) : null;
    early.set(r.mint, { p0, ret5: p0 && p5 != null ? p5 / p0 - 1 : null });
  }
  const out = rows.map((r) => {
    const g = Date.parse(r.graduated_at);
    const pool = r.pool ? info.get(r.pool) : null;
    const curve = r.curve ? info.get(r.curve) : null;
    const e = early.get(r.mint);
    return {
      mint: r.mint,
      pool: r.pool,
      p0: e?.p0 ?? null,
      ret_5m: r4(e?.ret5 ?? null),
      liq0: pool?.reserve_in_usd != null ? Number(pool.reserve_in_usd) : null,
      buyers_curve: curve?.transactions?.h24?.buyers ?? null,
      stage: 1,
      next_check_at: new Date(Math.max(now, g + 62 * 60_000)).toISOString(),
      updated_at: new Date().toISOString(),
    };
  });
  await ingestSafe("pod_graduations", out, "mint");
}

async function laterStage(r: GradRow) {
  const g = Math.floor(Date.parse(r.graduated_at) / 1000);
  const upd: Record<string, unknown> = { mint: r.mint, updated_at: new Date().toISOString() };
  // guard: never evaluate a horizon before it has passed (next_check_at may be rewritten by other writers)
  const due = g + ({ 1: 3720, 2: 6 * 3600 + 120, 3: 24 * 3600 + 300 } as Record<number, number>)[r.stage];
  if (due && Date.now() / 1000 < due) {
    upd.next_check_at = new Date(due * 1000).toISOString();
    return ingestSafe("pod_graduations", [upd], "mint");
  }
  const retry = (mins: number, max: number, note: string) => {
    upd.tries = r.tries + 1;
    if (r.tries + 1 >= max) {
      upd.stage = 4;
      upd.note = note;
      studyStats.noData++;
    } else upd.next_check_at = new Date(Date.now() + mins * 60_000).toISOString();
  };
  if (!r.pool) {
    r.pool = await findPool(r.mint);
    if (r.pool) upd.pool = r.pool;
  }
  if (!r.pool) {
    retry(15, 4, "no post-graduation pool on CoinGecko");
    return ingestSafe("pod_graduations", [upd], "mint");
  }
  if (r.stage === 1) {
    const c = await ohlcv(r.pool, 1, g + 3600 + 60, 80, "ohlcv:study1h");
    const p0 = c ? entryPrice(c, g) : null;
    if (!c || !p0) {
      retry(10, 4, "no CoinGecko candles after graduation");
      return ingestSafe("pod_graduations", [upd], "mint");
    }
    const p5 = priceAt(c, g + 300, 60), p1h = priceAt(c, g + 3600, 60);
    const w = window(c, Math.floor(g / 60) * 60, g + 3600, p0);
    const ret1h = p1h != null ? p1h / p0 - 1 : null;
    Object.assign(upd, {
      p0, ret_5m: r4(p5 != null ? p5 / p0 - 1 : null), ret_1h: r4(ret1h), peak_1h: r4(w.peak), mdd_1h: r4(w.mdd),
      verdict: verdict(ret1h), stage: 2, tries: 0, next_check_at: new Date((g + 6 * 3600 + 120) * 1000).toISOString(),
    });
  } else if (r.stage === 2) {
    const c = await ohlcv(r.pool, 5, g + 6 * 3600 + 300, 80, "ohlcv:study6h");
    const p6 = c && r.p0 ? priceAt(c, g + 6 * 3600, 300) : null;
    Object.assign(upd, { ret_6h: r4(p6 != null && r.p0 ? p6 / r.p0 - 1 : null), stage: 3, next_check_at: new Date((g + 24 * 3600 + 300) * 1000).toISOString() });
  } else if (r.stage === 3) {
    const c = await ohlcv(r.pool, 15, g + 24 * 3600 + 900, 100, "ohlcv:study24h");
    if (c && r.p0) {
      const p24 = priceAt(c, g + 24 * 3600, 900);
      const w = window(c, Math.floor(g / 900) * 900, g + 24 * 3600, r.p0);
      Object.assign(upd, { ret_24h: r4(p24 != null ? p24 / r.p0 - 1 : null), peak_24h: r4(w.peak), mdd_24h: r4(w.mdd) });
    }
    const m = await cg<any>(`/onchain/networks/solana/pools/multi/${r.pool}`, "pools_multi:study");
    const res = m?.data?.[0]?.attributes?.reserve_in_usd;
    if (res != null) upd.liq_24h = Number(res);
    upd.stage = 4;
  }
  studyStats.stage[Math.min(4, Number(upd.stage ?? r.stage))]++;
  return ingestSafe("pod_graduations", [upd], "mint");
}

async function studyPass() {
  if (level() === "killed") return;
  const rows = await select<GradRow>(
    `pod_graduations?launchpad=eq.pumpfun&stage=lt.4&next_check_at=lte.${new Date().toISOString()}&order=next_check_at.asc&limit=25&select=mint,pool,curve,graduated_at,stage,tries,p0`,
  );
  if (!rows.length) return;
  studyStats.checks += rows.length;
  const s0 = rows.filter((r) => r.stage === 0);
  if (s0.length) await stage0(s0);
  for (const r of rows.filter((x) => x.stage > 0)) await laterStage(r);
}

// ---------------------------------------------------------------- backfill
interface BackfillState {
  credits: number;
  added: number;
  hours: number[];
  done: boolean;
}
const BF_HOURS: number[] = Array.from({ length: 144 }, (_, i) => 25 + i); // pools created 25h..168h ago (7 days)

async function backfillHour(h: number, st: BackfillState) {
  const spend = () => st.credits++;
  const pools: { pool: string; mint: string; created: string }[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await cg<any>(
      `/onchain/pools/megafilter?networks=solana&dexes=pumpswap&pool_created_hour_min=${h}&pool_created_hour_max=${h + 1}&reserve_in_usd_min=100&sort=h24_tx_count_desc&page=${page}`,
      "megafilter:backfill",
    );
    spend();
    const d: any[] = r?.data ?? [];
    for (const p of d) {
      const mint = String(p.relationships?.base_token?.data?.id ?? "").replace(/^solana_/, "");
      if (mint) pools.push({ pool: p.attributes.address, mint, created: p.attributes.pool_created_at });
    }
    if (d.length < 20) break;
  }
  if (!pools.length) return;
  // verify on-chain: pump.fun curve PDA exists and is complete
  const curves = pools.map((p) => {
    try {
      return pumpCurvePda(p.mint);
    } catch {
      return null;
    }
  });
  const accs = await getMultipleAccounts(curves.map((c) => c ?? "11111111111111111111111111111111"));
  const verified = pools
    .map((p, i) => ({ ...p, curve: curves[i]!, acc: accs[i] }))
    .filter((p) => p.curve && p.acc && p.acc.owner === PUMP_PROGRAM && parsePumpCurve(p.acc.data)?.complete);
  if (!verified.length) return;
  const known = new Set(
    (await select<{ mint: string }>(`pod_graduations?mint=in.(${verified.map((v) => v.mint).join(",")})&select=mint`)).map((r) => r.mint),
  );
  const todo = verified.filter((v) => !known.has(v.mint));
  // token creation time = CoinGecko pool_created_at of the bonding-curve pool (30 per call)
  const created = new Map<string, string>();
  const names = new Map<string, { name: string; symbol: string }>();
  for (let i = 0; i < todo.length; i += 30) {
    const r = await cg<any>(`/onchain/networks/solana/pools/multi/${todo.slice(i, i + 30).map((t) => t.curve).join(",")}`, "pools_multi:backfill");
    spend();
    for (const p of r?.data ?? []) {
      created.set(p.attributes.address, p.attributes.pool_created_at);
      const nm = String(p.attributes.name ?? "").split(" / ")[0];
      names.set(p.attributes.address, { name: nm, symbol: nm });
    }
  }
  for (const t of todo) {
    if (st.credits >= env.backfillBudget || level() !== "ok") return;
    const g = Math.floor(Date.parse(t.created) / 1000);
    const c1 = await ohlcv(t.pool, 1, g + 3600 + 60, 80, "ohlcv:backfill");
    spend();
    const p0 = c1 ? entryPrice(c1, g) : null;
    if (!c1 || !p0) continue;
    const c15 = await ohlcv(t.pool, 15, g + 24 * 3600 + 900, 100, "ohlcv:backfill");
    spend();
    const p5 = priceAt(c1, g + 300, 60), p1h = priceAt(c1, g + 3600, 60);
    const w1 = window(c1, Math.floor(g / 60) * 60, g + 3600, p0);
    const p6 = c15 ? priceAt(c15, g + 6 * 3600, 900) : null, p24 = c15 ? priceAt(c15, g + 24 * 3600, 900) : null;
    const w24 = c15 ? window(c15, Math.floor(g / 900) * 900, g + 24 * 3600, p0) : { peak: null, mdd: null };
    const createdAt = created.get(t.curve) ?? null;
    const ret1h = p1h != null ? p1h / p0 - 1 : null;
    const cv = parsePumpCurve(t.acc!.data)!;
    const ok = await ingestSafe(
      "pod_graduations",
      [{
        mint: t.mint, launchpad: "pumpfun", name: names.get(t.curve)?.name ?? null, symbol: names.get(t.curve)?.symbol ?? null,
        curve: t.curve, pool: t.pool, created_at: createdAt, graduated_at: t.created,
        ttg_s: createdAt ? Math.round((Date.parse(t.created) - Date.parse(createdAt)) / 1000) : null,
        source: "backfill", mayhem: cv.mayhem, p0, ret_5m: r4(p5 != null ? p5 / p0 - 1 : null), ret_1h: r4(ret1h),
        peak_1h: r4(w1.peak), mdd_1h: r4(w1.mdd), ret_6h: r4(p6 != null ? p6 / p0 - 1 : null), ret_24h: r4(p24 != null ? p24 / p0 - 1 : null),
        peak_24h: r4(w24.peak), mdd_24h: r4(w24.mdd), verdict: verdict(ret1h), stage: 4, updated_at: new Date().toISOString(),
      }],
      "mint",
    );
    if (ok) {
      st.added++;
      requestAsset(t.mint).then((a) => {
        if (a) void ingestSafe("pod_graduations", [{ mint: t.mint, image: a.image, name: a.name, symbol: a.symbol }], "mint");
      });
    }
  }
}

async function backfillLoop(stop: () => boolean) {
  const st: BackfillState = (await kvGet<BackfillState>("backfill").catch(() => null)) ?? { credits: 0, added: 0, hours: [], done: false };
  Object.assign(studyStats.backfill, st);
  if (!env.backfillEnabled || BF_HOURS.every((h) => st.hours.includes(h))) return;
  for (const h of BF_HOURS) {
    if (stop()) return;
    if (st.hours.includes(h)) continue;
    if (st.credits >= env.backfillBudget) break;
    while (level() !== "ok" && !stop()) await sleep(60_000);
    try {
      await backfillHour(h, st);
      st.hours.push(h);
    } catch (e) {
      log("backfill hour failed", h, (e as Error).message);
    }
    studyStats.backfill = { ...st, hour: h };
    await kvSet("backfill", st);
    log("backfill", { hour: h, credits: st.credits, added: st.added });
    await sleep(2000);
  }
  st.done = true;
  await kvSet("backfill", st);
  studyStats.backfill = { ...st };
}

export function startStudy(stop: () => boolean) {
  const loop = async () => {
    while (!stop()) {
      try {
        await studyPass();
      } catch (e) {
        log("study pass failed", (e as Error).message);
      }
      await sleep(20_000);
    }
  };
  void loop();
  void backfillLoop(stop);
}

import "server-only";
import { sel } from "./db";
import type { GradRow } from "./types";
import { likelyScore } from "@pod/shared/rules";

const COLS =
  "mint,launchpad,symbol,name,image,graduated_at,created_at,ttg_s,dev_buy_pct,sniper_pct,top_holder_pct,buyers_curve,mayhem,source,p0,ret_5m,ret_1h,ret_6h,ret_24h,peak_1h,peak_24h,mdd_1h,mdd_24h,liq0,liq_24h,verdict,stage,note";

/** All pump.fun graduations (live + backfill), paged through PostgREST's 1000-row limit. */
export async function allGraduations(revalidate = 60): Promise<GradRow[]> {
  const out: GradRow[] = [];
  for (let off = 0; off < 20000; off += 1000) {
    const rows = await sel<GradRow>(`pod_graduations?launchpad=eq.pumpfun&select=${COLS}&order=graduated_at.desc&limit=1000&offset=${off}`, revalidate);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export const median = (a: number[]) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const quant = (a: number[], q: number) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const nums = (rows: GradRow[], k: keyof GradRow) => rows.map((r) => r[k]).filter((v): v is number => typeof v === "number" && isFinite(v));

export interface Slice {
  label: string;
  n: number;
  pumpedPct: number | null;
  medRet1h: number | null;
  medRet24h: number | null;
}
function slice(label: string, rows: GradRow[]): Slice {
  const judged = rows.filter((r) => r.verdict);
  return {
    label,
    n: judged.length,
    pumpedPct: judged.length ? (judged.filter((r) => r.verdict === "PUMPED").length / judged.length) * 100 : null,
    medRet1h: median(nums(judged, "ret_1h")),
    medRet24h: median(nums(rows, "ret_24h")),
  };
}
function bucket(rows: GradRow[], k: keyof GradRow, edges: [string, (v: number) => boolean][]): Slice[] {
  return edges.map(([label, f]) => slice(label, rows.filter((r) => typeof r[k] === "number" && f(r[k] as number))));
}

export async function studySummary() {
  const all = await allGraduations();
  const judged = all.filter((r) => r.verdict);
  const live = all.filter((r) => r.source === "live");
  const history = all.filter((r) => r.source === "backfill"); // newest first, like `all`
  const horizons = [
    ["+5m", "ret_5m"],
    ["+1h", "ret_1h"],
    ["+6h", "ret_6h"],
    ["+24h", "ret_24h"],
  ] as const;
  // survival = share of graduates still at or above the graduation price at each horizon
  const survival = horizons.map(([label, k]) => {
    const v = nums(all, k);
    return { label, n: v.length, above: v.length ? (v.filter((x) => x > 0).length / v.length) * 100 : null, median: median(v), p25: quant(v, 0.25), p75: quant(v, 0.75) };
  });
  // distribution of 1h returns
  const r1 = nums(judged, "ret_1h");
  const bins: { label: string; lo: number; hi: number; n: number }[] = [
    ["≤-90%", -Infinity, -0.9], ["-90…-50%", -0.9, -0.5], ["-50…-20%", -0.5, -0.2], ["-20…0%", -0.2, 0],
    ["0…+20%", 0, 0.2], ["+20…+50%", 0.2, 0.5], ["+50…+100%", 0.5, 1], ["+100%+", 1, Infinity],
  ].map(([label, lo, hi]) => ({ label: label as string, lo: lo as number, hi: hi as number, n: 0 }));
  for (const v of r1) {
    const b = bins.find((b) => (b.lo === -Infinity ? v <= b.hi : v > b.lo && v <= b.hi)) ?? bins[bins.length - 1];
    b.n++;
  }
  const slices = {
    ttg: bucket(judged, "ttg_s", [
      ["< 5 min", (v) => v < 300],
      ["5–15 min", (v) => v >= 300 && v < 900],
      ["15–60 min", (v) => v >= 900 && v < 3600],
      ["1–6 h", (v) => v >= 3600 && v < 21600],
      ["> 6 h", (v) => v >= 21600],
    ]),
    sniper: bucket(judged, "sniper_pct", [
      ["< 3%", (v) => v < 3],
      ["3–10%", (v) => v >= 3 && v < 10],
      ["10–20%", (v) => v >= 10 && v < 20],
      ["≥ 20%", (v) => v >= 20],
    ]),
    dev: bucket(judged, "dev_buy_pct", [
      ["0%", (v) => v === 0],
      ["0–5%", (v) => v > 0 && v < 5],
      ["≥ 5%", (v) => v >= 5],
    ]),
    buyers: bucket(judged, "buyers_curve", [
      ["< 100", (v) => v < 100],
      ["100–300", (v) => v >= 100 && v < 300],
      ["300–1000", (v) => v >= 300 && v < 1000],
      ["≥ 1000", (v) => v >= 1000],
    ]),
    mayhem: [slice("Mayhem mode", judged.filter((r) => r.mayhem === true)), slice("Normal", judged.filter((r) => r.mayhem === false))],
    source: [slice("Watched live", judged.filter((r) => r.source === "live")), slice("From history", judged.filter((r) => r.source === "backfill"))],
  };
  // backtest of the Likely score using the signals stored at graduation (snipers, dev buy, top holder)
  const scored = judged
    .filter((r) => r.sniper_pct != null || r.dev_buy_pct != null || r.top_holder_pct != null)
    .map((r) => ({ r, s: likelyScore({ velocity: null, sniperPct: r.sniper_pct, devBuyPct: r.dev_buy_pct, topHolderPct: r.top_holder_pct, buyers5m: null, sellers5m: null, mintAuth: null, freezeAuth: null }) }));
  const bt = (call: string) => {
    const x = scored.filter((z) => z.s.call === call);
    return { n: x.length, pumpedPct: x.length ? (x.filter((z) => z.r.verdict === "PUMPED").length / x.length) * 100 : null };
  };
  const backtest = { pump: bt("LIKELY PUMP"), dump: bt("LIKELY DUMP") };
  const liqRet = all.filter((r) => r.liq0 && r.liq_24h).map((r) => r.liq_24h! / r.liq0!);
  return {
    total: all.length,
    live: live.length,
    liveJudged: judged.filter((r) => r.source === "live").length,
    /** hour not up yet (a note is only written when CoinGecko had no pool/candles to judge) */
    waiting: live.filter((r) => !r.verdict && !r.note).length,
    noData: live.filter((r) => !r.verdict && r.note).length,
    backfill: all.length - live.length,
    /** graduation dates covered by the one-off history import, oldest and newest */
    backfillRange: history.length ? ([history[history.length - 1].graduated_at, history[0].graduated_at] as const) : null,
    judged: judged.length,
    pumped: judged.filter((r) => r.verdict === "PUMPED").length,
    pumpedPct: judged.length ? (judged.filter((r) => r.verdict === "PUMPED").length / judged.length) * 100 : null,
    medRet1h: median(r1),
    medRet24h: median(nums(all, "ret_24h")),
    medPeak1h: median(nums(all, "peak_1h")),
    medMdd24h: median(nums(all, "mdd_24h")),
    medTtg: median(nums(all, "ttg_s")),
    medLiqRetained: median(liqRet),
    backtest,
    survival,
    bins,
    slices,
    recent: all.slice(0, 40),
    recentJudged: judged.slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
}
export type StudySummary = Awaited<ReturnType<typeof studySummary>>;

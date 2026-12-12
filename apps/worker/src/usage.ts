// Tracks CoinGecko credits (WS messages + REST calls) and Helius usage; enforces the daily kill-switch.
import { budgetLevel, credits, type Level } from "@pod/shared/budget";
import { rpc, select } from "./db.ts";
import { env, log } from "./env.ts";

type Counter = Record<string, number>;
const pendingWs: Counter = {};
const pendingRest: Counter = {};
const pendingHelius: Counter = {};
const totalWs: Counter = {};
const totalRest: Counter = {};
const totalHelius: Counter = {};
let dbCreditsToday = 0; // all sources, as last read from the DB (includes our flushed deltas)
let unflushedCredits = 0;
let lastLevel: Level = "ok";
const listeners: ((l: Level) => void)[] = [];
// per-second rate window
const rateWin: { t: number; k: string }[] = [];

export function countWs(channel: string) {
  pendingWs[channel] = (pendingWs[channel] ?? 0) + 1;
  totalWs[channel] = (totalWs[channel] ?? 0) + 1;
  unflushedCredits += 0.1;
  rateWin.push({ t: Date.now(), k: channel });
  maybeLevelChange();
}
export function countRest(key: string) {
  pendingRest[key] = (pendingRest[key] ?? 0) + 1;
  totalRest[key] = (totalRest[key] ?? 0) + 1;
  unflushedCredits += 1;
  maybeLevelChange();
}
export function countHelius(key: string, n = 1) {
  pendingHelius[key] = (pendingHelius[key] ?? 0) + n;
  totalHelius[key] = (totalHelius[key] ?? 0) + n;
}

export function creditsToday() {
  return Math.round((dbCreditsToday + unflushedCredits) * 10) / 10;
}
export function level(): Level {
  return budgetLevel(creditsToday(), env.dailyCreditCap);
}
export function onLevelChange(fn: (l: Level) => void) {
  listeners.push(fn);
}
function maybeLevelChange() {
  const l = level();
  if (l !== lastLevel) {
    log("budget level", lastLevel, "->", l, "credits today", creditsToday());
    lastLevel = l;
    for (const fn of listeners) fn(l);
  }
}

export function rates(windowMs = 60_000): Record<string, number> {
  const now = Date.now();
  while (rateWin.length && rateWin[0].t < now - windowMs) rateWin.shift();
  const out: Record<string, number> = {};
  for (const x of rateWin) out[x.k] = (out[x.k] ?? 0) + 1;
  for (const k of Object.keys(out)) out[k] = Math.round((out[k] / (windowMs / 1000)) * 100) / 100;
  return out;
}
export function totals() {
  return { ws: { ...totalWs }, rest: { ...totalRest }, helius: { ...totalHelius } };
}

const sum = (c: Counter) => Object.values(c).reduce((a, b) => a + b, 0);
function take(c: Counter): Counter {
  const out = { ...c };
  for (const k of Object.keys(c)) delete c[k];
  return out;
}

export async function flushUsage() {
  const ws = take(pendingWs), rest = take(pendingRest), helius = take(pendingHelius);
  const cr = credits(sum(ws), sum(rest));
  if (!sum(ws) && !sum(rest) && !sum(helius)) return refreshToday();
  try {
    await rpc("pod_usage_add", { secret: env.ingestSecret, p_src: "worker", p_ws: ws, p_rest: sum(rest), p_rest_by: rest, p_helius: helius, p_credits: cr });
    unflushedCredits = Math.max(0, unflushedCredits - cr);
  } catch (e) {
    log("usage flush failed", (e as Error).message);
    // put back
    for (const [k, v] of Object.entries(ws)) pendingWs[k] = (pendingWs[k] ?? 0) + v;
    for (const [k, v] of Object.entries(rest)) pendingRest[k] = (pendingRest[k] ?? 0) + v;
    for (const [k, v] of Object.entries(helius)) pendingHelius[k] = (pendingHelius[k] ?? 0) + v;
    return;
  }
  await refreshToday();
}

export async function refreshToday() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const rows = await select<{ credits: number }>(`pod_usage?day=eq.${day}&select=credits`);
    dbCreditsToday = rows.reduce((a, r) => a + Number(r.credits), 0);
    maybeLevelChange();
  } catch (e) {
    log("usage refresh failed", (e as Error).message);
  }
}

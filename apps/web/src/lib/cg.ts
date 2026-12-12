import "server-only";
import { budgetLevel, restAllowed } from "@pod/shared/budget";
import { sel, ingest, usageAdd } from "./db";

const CAP = Number(process.env.CG_DAILY_CREDIT_CAP || 25000);

async function creditsToday(): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  const rows = await sel<{ credits: number }>(`pod_usage?day=eq.${day}&select=credits`).catch(() => []);
  return rows.reduce((a, r) => a + Number(r.credits), 0);
}

/**
 * CoinGecko REST through a Supabase cache. Fresh cache rows are served without calling CoinGecko; every real
 * call is counted in pod_usage (src=web). When the daily kill-switch trips, stale cache is served instead.
 */
export async function cgCached<T = unknown>(path: string, key: string, ttlS: number): Promise<{ data: T | null; fetchedAt: string | null; cached: boolean }> {
  const k = path;
  const rows = await sel<{ data: T; fetched_at: string }>(`pod_ohlcv_cache?k=eq.${encodeURIComponent(k)}&select=data,fetched_at`).catch(() => []);
  const hit = rows[0];
  if (hit && Date.now() - Date.parse(hit.fetched_at) < ttlS * 1000) return { data: hit.data, fetchedAt: hit.fetched_at, cached: true };
  if (!restAllowed(budgetLevel(await creditsToday(), CAP))) return { data: hit?.data ?? null, fetchedAt: hit?.fetched_at ?? null, cached: true };
  const r = await fetch(`https://pro-api.coingecko.com/api/v3${path}`, {
    headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY!, accept: "application/json" },
    cache: "no-store",
  }).catch(() => null);
  await usageAdd({ [key]: 1 });
  if (!r || !r.ok) return { data: hit?.data ?? null, fetchedAt: hit?.fetched_at ?? null, cached: true };
  const data = (await r.json()) as T;
  const fetchedAt = new Date().toISOString();
  await ingest("pod_ohlcv_cache", [{ k, data, fetched_at: fetchedAt }], "k").catch(() => {});
  return { data, fetchedAt, cached: false };
}

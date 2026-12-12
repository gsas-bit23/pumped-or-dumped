import { env, log } from "./env.ts";

const headers = () => ({
  apikey: env.supabaseAnon,
  Authorization: `Bearer ${env.supabaseAnon}`,
  "content-type": "application/json",
});

export async function rpc<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`rpc ${name} ${r.status}: ${txt.slice(0, 300)}`);
  return (txt ? JSON.parse(txt) : null) as T;
}

/** Upsert rows (same keys) into a pod_ table through the secret-checked RPC. Splits big batches. */
export async function ingest(tbl: string, rows: Record<string, unknown>[], conflict?: string): Promise<void> {
  if (!rows.length) return;
  // group rows by key signature so every batch has identical columns
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const r of rows) {
    const sig = Object.keys(r).sort().join(",");
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig)!.push(r);
  }
  for (const g of groups.values()) {
    for (let i = 0; i < g.length; i += 200) {
      await rpc("pod_ingest", { secret: env.ingestSecret, tbl, rows: g.slice(i, i + 200), conflict: conflict ?? null });
    }
  }
}

export async function ingestSafe(tbl: string, rows: Record<string, unknown>[], conflict?: string) {
  try {
    await ingest(tbl, rows, conflict);
    return true;
  } catch (e) {
    log("ingest failed", tbl, rows.length, (e as Error).message);
    return false;
  }
}

export async function select<T = Record<string, unknown>>(pathAndQuery: string): Promise<T[]> {
  const r = await fetch(`${env.supabaseUrl}/rest/v1/${pathAndQuery}`, { headers: headers(), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`select ${pathAndQuery.split("?")[0]} ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()) as T[];
}

export async function kvSet(k: string, v: unknown) {
  return ingestSafe("pod_kv", [{ k, v, updated_at: new Date().toISOString() }], "k");
}
export async function kvGet<T>(k: string): Promise<T | null> {
  const rows = await select<{ v: T }>(`pod_kv?k=eq.${encodeURIComponent(k)}&select=v`);
  return rows[0]?.v ?? null;
}

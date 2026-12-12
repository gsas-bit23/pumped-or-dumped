import "server-only";

const URL_ = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const headers = () => ({ apikey: ANON(), Authorization: `Bearer ${ANON()}`, "content-type": "application/json" });

/** Read from a pod_ table via PostgREST (anon, RLS read-only). */
export async function sel<T = Record<string, unknown>>(pathAndQuery: string, revalidate = 0): Promise<T[]> {
  const r = await fetch(`${URL_()}/rest/v1/${pathAndQuery}`, {
    headers: headers(),
    ...(revalidate ? { next: { revalidate } } : { cache: "no-store" as const }),
  });
  if (!r.ok) throw new Error(`db ${pathAndQuery.split("?")[0]} ${r.status}`);
  return (await r.json()) as T[];
}

/** Server-side write through the secret-checked RPC (secret never leaves the server). */
export async function ingest(tbl: string, rows: Record<string, unknown>[], conflict?: string) {
  const r = await fetch(`${URL_()}/rest/v1/rpc/pod_ingest`, {
    method: "POST",
    headers: headers(),
    cache: "no-store",
    body: JSON.stringify({ secret: process.env.POD_INGEST_SECRET, tbl, rows, conflict: conflict ?? null }),
  });
  if (!r.ok) throw new Error(`ingest ${tbl} ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export async function usageAdd(rest: Record<string, number>) {
  const n = Object.values(rest).reduce((a, b) => a + b, 0);
  await fetch(`${URL_()}/rest/v1/rpc/pod_usage_add`, {
    method: "POST",
    headers: headers(),
    cache: "no-store",
    body: JSON.stringify({ secret: process.env.POD_INGEST_SECRET, p_src: "web", p_ws: {}, p_rest: n, p_rest_by: rest, p_helius: {}, p_credits: n }),
  }).catch(() => {});
}

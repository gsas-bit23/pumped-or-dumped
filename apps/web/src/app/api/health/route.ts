import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { sel } from "@/lib/db";
import { publicHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

/** Worker health snapshot (written every 15s by the worker) + today's CoinGecko credit usage by source. */
export async function GET(req: Request) {
  const rl = limited(req, "health", 30);
  if (rl) return rl;
  const day = new Date().toISOString().slice(0, 10);
  const [h, usage, key] = await Promise.all([
    sel<{ v: Record<string, unknown>; updated_at: string }>("pod_kv?k=eq.health&select=v,updated_at"),
    sel(`pod_usage?day=eq.${day}&select=src,ws,rest,rest_by,credits,updated_at`),
    sel<{ v: unknown }>("pod_kv?k=eq.cg_key&select=v"),
  ]);
  const age = h[0] ? (Date.now() - Date.parse(h[0].updated_at)) / 1000 : null;
  return NextResponse.json(
    { worker: publicHealth(h[0]?.v ?? null), worker_snapshot_age_s: age, worker_alive: age != null && age < 60, usage_today: usage, cg_key: key[0]?.v ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { ingest } from "@/lib/db";
import { isMint } from "@/lib/format";
import { poolFor } from "@/lib/pool";

export const dynamic = "force-dynamic";
const TTL_S = 90;

/** Heartbeat from an open token page: the worker streams CoinGecko G2/G3 for watched pools while the TTL is alive. */
export async function POST(req: Request) {
  const rl = limited(req, "watch", 12);
  if (rl) return rl;
  const { mint } = (await req.json().catch(() => ({}))) as { mint?: string };
  if (typeof mint !== "string" || !isMint(mint)) return NextResponse.json({ error: "bad mint" }, { status: 400 });
  const { pool } = await poolFor(mint);
  if (!pool) return NextResponse.json({ pool: null });
  await ingest("pod_watch", [{ mint, pool, expires_at: new Date(Date.now() + TTL_S * 1000).toISOString(), requested_at: new Date().toISOString() }], "mint");
  return NextResponse.json({ pool, ttl: TTL_S });
}

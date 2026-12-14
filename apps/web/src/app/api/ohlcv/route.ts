import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { cgCached } from "@/lib/cg";
import { isMint } from "@/lib/format";
import { poolFor } from "@/lib/pool";

export const dynamic = "force-dynamic";

/** Chart history: CoinGecko onchain pool OHLCV (1-minute candles, USD, base token), cached in Supabase for 30s. */
export async function GET(req: Request) {
  const rl = limited(req, "ohlcv", 30);
  if (rl) return rl;
  const mint = new URL(req.url).searchParams.get("mint") || "";
  if (!isMint(mint)) return NextResponse.json({ error: "bad mint" }, { status: 400 });
  const { pool } = await poolFor(mint);
  if (!pool) return NextResponse.json({ pool: null, candles: [] });
  const { data, fetchedAt } = await cgCached<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=300&currency=usd&token=base`,
    "ohlcv:token_page",
    30,
  );
  const candles = [...(data?.data?.attributes?.ohlcv_list ?? [])].sort((a, b) => a[0] - b[0]);
  return NextResponse.json({ pool, candles, fetchedAt }, { headers: { "Cache-Control": "no-store" } });
}

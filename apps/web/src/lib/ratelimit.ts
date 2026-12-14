import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

/**
 * Small per-instance sliding-window limiter keyed by client IP (IPv6 collapsed to its /64 so one host can't rotate
 * addresses). IPs are hashed before they are held in memory. Serverless instances each keep their own window, so this
 * is a brake on abuse of CoinGecko / Helius / devnet / Supabase-write routes, not an exact global quota.
 */
const hits = new Map<string, number[]>();
let sweepAt = 0;

export function clientKey(req: Request): string {
  const h = req.headers;
  let ip = (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "local").trim();
  if (ip.includes(":") && !ip.includes(".")) ip = ip.split(":").slice(0, 4).join(":") + "::/64";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}

/** Returns a 429 response when `bucket` is over `limit` requests per `windowS` for this client, else null. */
export function limited(req: Request, bucket: string, limit: number, windowS = 60): NextResponse | null {
  const now = Date.now();
  const key = `${bucket}:${clientKey(req)}`;
  const arr = (hits.get(key) ?? []).filter((t) => t > now - windowS * 1000);
  if (now - sweepAt > 60_000) {
    sweepAt = now;
    for (const [k, v] of hits) if (!v.length || v[v.length - 1] < now - 600_000) hits.delete(k);
  }
  if (arr.length >= limit) {
    hits.set(key, arr);
    const retry = Math.max(1, Math.ceil((arr[0] + windowS * 1000 - now) / 1000));
    return NextResponse.json({ error: "too many requests, slow down" }, { status: 429, headers: { "Retry-After": String(retry), "Cache-Control": "no-store" } });
  }
  arr.push(now);
  hits.set(key, arr);
  return null;
}

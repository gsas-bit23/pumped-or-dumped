import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { currentWallet } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const rl = limited(req, "me", 60);
  if (rl) return rl;
  return NextResponse.json({ wallet: await currentWallet() }, { headers: { "Cache-Control": "no-store" } });
}

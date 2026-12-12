import { NextResponse } from "next/server";
import { currentWallet } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ wallet: await currentWallet() }, { headers: { "Cache-Control": "no-store" } });
}

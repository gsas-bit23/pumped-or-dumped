import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { signInMessage } from "@/lib/session";
import { isMint as isCa } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const rl = limited(req, "nonce", 20);
  if (rl) return rl;
  const wallet = new URL(req.url).searchParams.get("wallet") || "";
  if (!isCa(wallet)) return NextResponse.json({ error: "bad wallet" }, { status: 400 });
  return NextResponse.json({ message: signInMessage(wallet) }, { headers: { "Cache-Control": "no-store" } });
}

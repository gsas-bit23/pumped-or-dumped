import { NextResponse } from "next/server";
import { signInMessage } from "@/lib/session";
import { isMint as isCa } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") || "";
  if (!isCa(wallet)) return NextResponse.json({ error: "bad wallet" }, { status: 400 });
  return NextResponse.json({ message: signInMessage(wallet) }, { headers: { "Cache-Control": "no-store" } });
}

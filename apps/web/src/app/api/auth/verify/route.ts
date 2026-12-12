import { NextResponse } from "next/server";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { checkMessage, sessionToken, COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { wallet?: string; message?: string; signature?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const { wallet = "", message = "", signature = "" } = body;
  const err = checkMessage(wallet, message);
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  let ok = false;
  try {
    const pk = bs58.decode(wallet);
    const sig = bs58.decode(signature);
    ok = pk.length === 32 && sig.length === 64 && nacl.sign.detached.verify(new TextEncoder().encode(message), sig, pk);
  } catch {
    ok = false;
  }
  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  const { token, maxAge } = sessionToken(wallet);
  const res = NextResponse.json({ wallet });
  res.cookies.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge });
  return res;
}

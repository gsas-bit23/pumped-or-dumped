import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { COOKIE } from "@/lib/session";

export async function POST(req: Request) {
  const rl = limited(req, "logout", 20);
  if (rl) return rl;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}

import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "pod_session";
const SESSION_DAYS = 7;
const NONCE_TTL = 5 * 60;

function key() {
  const s = process.env.SESSION_SECRET || process.env.POD_INGEST_SECRET;
  if (!s) throw new Error("server secret missing");
  return createHmac("sha256", "pod-session-v1").update(s).digest();
}
const mac = (s: string) => createHmac("sha256", key()).update(s).digest("base64url");
function eq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signInMessage(wallet: string) {
  const ts = Math.floor(Date.now() / 1000);
  const rnd = randomBytes(9).toString("base64url");
  const nonce = `${ts}.${rnd}.${mac(`${wallet}|${ts}|${rnd}`)}`;
  return `POD sign-in\n\nSign this message to prove you own this wallet. No transaction, no fees.\n\nWallet: ${wallet}\nNonce: ${nonce}`;
}

/** Validates message structure + server nonce. Returns error string or null. */
export function checkMessage(wallet: string, message: string): string | null {
  const m = message.match(/\nWallet: ([1-9A-HJ-NP-Za-km-z]{32,44})\nNonce: (\d+)\.([\w-]+)\.([\w-]+)$/);
  if (!m || !message.startsWith("POD sign-in\n")) return "bad message";
  const [, w, ts, rnd, sig] = m;
  if (w !== wallet) return "wallet mismatch";
  if (!eq(sig, mac(`${w}|${ts}|${rnd}`))) return "bad nonce";
  if (Math.floor(Date.now() / 1000) - Number(ts) > NONCE_TTL) return "nonce expired";
  return null;
}

export function sessionToken(wallet: string) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  return { token: `${wallet}.${exp}.${mac(`s|${wallet}|${exp}`)}`, maxAge: SESSION_DAYS * 86400 };
}

export async function currentWallet(): Promise<string | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return null;
  const [w, exp, sig] = v.split(".");
  if (!w || !exp || !sig) return null;
  if (!eq(sig, mac(`s|${w}|${exp}`))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return w;
}

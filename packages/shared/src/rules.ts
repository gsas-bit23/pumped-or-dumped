// POD rules: one definition used by the worker, the web app and the devnet grader.

/**
 * PUMPED / DUMPED rule. Entry = graduation price p0 (open of the first 1-minute CoinGecko candle of the
 * post-graduation pool at or after the graduation minute). A graduate is PUMPED if the CoinGecko close one hour
 * after graduation is above p0 (ret_1h > 0), otherwise DUMPED. No data -> pending (null).
 */
export const VERDICT_HORIZON_S = 3600;
export type Verdict = "PUMPED" | "DUMPED";
export function verdict(ret1h: number | null | undefined): Verdict | null {
  if (ret1h == null || !Number.isFinite(ret1h)) return null;
  return ret1h > 0 ? "PUMPED" : "DUMPED";
}

/** Call kinds stored on-chain (u8). */
export const CALL_KIND = { PUMPED: 0, DUMPED: 1, GRAD_30M: 2 } as const;
export type CallKind = (typeof CALL_KIND)[keyof typeof CALL_KIND];
export const CALL_LABEL: Record<number, string> = { 0: "PUMPED", 1: "DUMPED", 2: "FAST FINISH" };
/** How long a PUMPED/DUMPED call waits for graduation before it is graded as not graduated. */
export const CALL_GRAD_WINDOW_S = 24 * 3600;
export const CALL_STATUS = { OPEN: 0, WON: 1, LOST: 2, VOID: 3 } as const;

export interface CallFacts {
  kind: number;
  createdAt: number; // unix s
  horizonS: number;
  graduatedAt: number | null; // unix s, null = not (yet) graduated
  ret1h: number | null; // post-graduation 1h return, null = not available yet
  now: number; // unix s
}

/**
 * Grade a call. Returns null while undecided.
 * - PUMPED wins if the token graduates within 24h of the call AND is PUMPED by the rule above.
 * - DUMPED wins if the token does not graduate within 24h of the call, or graduates and is DUMPED.
 * - GRAD_30M wins if the token graduates within horizon (30 min) of the call.
 * Calls on tokens that had already graduated before the call are VOID.
 */
export function gradeCall(f: CallFacts): { status: number; reason: string } | null {
  if (f.graduatedAt != null && f.graduatedAt < f.createdAt) return { status: CALL_STATUS.VOID, reason: "graduated before call" };
  if (f.kind === CALL_KIND.GRAD_30M) {
    const deadline = f.createdAt + f.horizonS;
    if (f.graduatedAt != null && f.graduatedAt <= deadline) return { status: CALL_STATUS.WON, reason: "graduated in time" };
    if (f.now > deadline) return { status: CALL_STATUS.LOST, reason: "did not graduate in time" };
    return null;
  }
  const deadline = f.createdAt + CALL_GRAD_WINDOW_S;
  const graduatedInWindow = f.graduatedAt != null && f.graduatedAt <= deadline;
  if (!graduatedInWindow) {
    if (f.now <= deadline) return null;
    return f.kind === CALL_KIND.DUMPED
      ? { status: CALL_STATUS.WON, reason: "never graduated" }
      : { status: CALL_STATUS.LOST, reason: "never graduated" };
  }
  const v = verdict(f.ret1h);
  if (!v) return null;
  const win = (v === "PUMPED") === (f.kind === CALL_KIND.PUMPED);
  return { status: win ? CALL_STATUS.WON : CALL_STATUS.LOST, reason: `graduated, ${v}` };
}

// ---------------- Likely Pump / Likely Dump score (transparent, documented in docs/TECHNICAL.md) ----------------
export interface ScoreInput {
  velocity: number | null; // %/min curve fill
  sniperPct: number | null; // % of supply bought by non-dev wallets in the creation slot + next slot
  devBuyPct: number | null; // % of supply bought by the creator in the create tx
  topHolderPct: number | null; // largest non-curve holder, % of supply
  buyers5m: number | null; // CoinGecko G5 unique buyers (5m)
  sellers5m: number | null; // CoinGecko G5 unique sellers (5m)
  mintAuth: boolean | null; // true = mint authority still set
  freezeAuth: boolean | null;
}
export interface ScorePart {
  key: string;
  label: string;
  points: number;
  value: string;
}
export interface Score {
  score: number; // 0..100
  call: "LIKELY PUMP" | "LIKELY DUMP";
  parts: ScorePart[];
  inputs: number; // how many inputs had data
}

const pct = (v: number) => `${v.toFixed(1)}%`;
export function likelyScore(x: ScoreInput): Score {
  const parts: ScorePart[] = [];
  let inputs = 0;
  const add = (key: string, label: string, points: number, value: string) => parts.push({ key, label, points, value });
  if (x.velocity != null) {
    inputs++;
    const v = x.velocity;
    add("speed", "Fill speed", v >= 5 ? 15 : v >= 2 ? 8 : v >= 0.5 ? 0 : -10, `${v.toFixed(2)}%/min`);
  }
  if (x.buyers5m != null && x.sellers5m != null && x.buyers5m + x.sellers5m > 0) {
    inputs++;
    const r = x.buyers5m / (x.buyers5m + x.sellers5m);
    add("flow", "Buyers vs sellers (5m)", r >= 0.6 ? 10 : r <= 0.4 ? -10 : 0, `${x.buyers5m}/${x.sellers5m}`);
  }
  if (x.sniperPct != null) {
    inputs++;
    const s = x.sniperPct;
    add("snipers", "Sniper share", s >= 20 ? -15 : s >= 10 ? -8 : s < 3 ? 5 : 0, pct(s));
  }
  if (x.devBuyPct != null) {
    inputs++;
    const d = x.devBuyPct;
    add("dev", "Dev buy", d >= 10 ? -10 : d >= 5 ? -5 : 0, pct(d));
  }
  if (x.topHolderPct != null) {
    inputs++;
    const h = x.topHolderPct;
    add("holder", "Top holder", h >= 10 ? -10 : h >= 5 ? -5 : 3, pct(h));
  }
  if (x.mintAuth != null) {
    inputs++;
    add("mint", "Mint authority", x.mintAuth ? -25 : 0, x.mintAuth ? "active" : "revoked");
  }
  if (x.freezeAuth != null) {
    inputs++;
    add("freeze", "Freeze authority", x.freezeAuth ? -25 : 0, x.freezeAuth ? "active" : "revoked");
  }
  const score = Math.max(0, Math.min(100, 50 + parts.reduce((a, p) => a + p.points, 0)));
  return { score, call: score > 50 ? "LIKELY PUMP" : "LIKELY DUMP", parts, inputs };
}

export type Badge = "good" | "warn" | "bad" | "none";
export function badgeSniper(v: number | null): Badge {
  return v == null ? "none" : v >= 20 ? "bad" : v >= 10 ? "warn" : "good";
}
export function badgeDev(v: number | null): Badge {
  return v == null ? "none" : v >= 10 ? "bad" : v >= 5 ? "warn" : "good";
}
export function badgeHolder(v: number | null): Badge {
  return v == null ? "none" : v >= 10 ? "bad" : v >= 5 ? "warn" : "good";
}
export function badgeAuth(active: boolean | null): Badge {
  return active == null ? "none" : active ? "bad" : "good";
}

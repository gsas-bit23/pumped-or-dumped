import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePumpCurve, progressPct, priceSol, velocityPctPerMin, etaSeconds, INITIAL_REAL_TOKEN, VIRTUAL_TOKEN_OFFSET, base58 } from "../src/curve.ts";
import { verdict, gradeCall, CALL_KIND, CALL_STATUS, likelyScore } from "../src/rules.ts";
import { credits, budgetLevel, channelAllowed } from "../src/budget.ts";

function curveBuf(rTok: bigint, rSol: bigint, complete = false) {
  const b = Buffer.alloc(206);
  b.writeBigUInt64LE(rTok + VIRTUAL_TOKEN_OFFSET, 8);
  b.writeBigUInt64LE(30_000_000_000n + rSol, 16);
  b.writeBigUInt64LE(rTok, 24);
  b.writeBigUInt64LE(rSol, 32);
  b.writeBigUInt64LE(1_000_000_000_000_000n, 40);
  b[48] = complete ? 1 : 0;
  b.fill(0, 49, 81);
  b[80] = 1;
  return new Uint8Array(b);
}

test("parses a pump.fun curve and computes progress", () => {
  const c = parsePumpCurve(curveBuf(INITIAL_REAL_TOKEN, 0n))!;
  assert.equal(c.virtualTokenReserves, 1_073_000_000_000_000n);
  assert.equal(progressPct(c), 0);
  assert.equal(c.complete, false);
  assert.equal(c.mayhem, false);
  const half = parsePumpCurve(curveBuf(INITIAL_REAL_TOKEN / 2n, 20_000_000_000n))!;
  assert.ok(Math.abs(progressPct(half) - 50) < 1e-9);
  const done = parsePumpCurve(curveBuf(0n, 85_000_000_000n, true))!;
  assert.equal(progressPct(done), 100);
  assert.equal(parsePumpCurve(new Uint8Array(10)), null);
  // fresh curve price: 30 SOL / 1.073B tokens
  assert.ok(Math.abs(priceSol(c) - 30 / 1_073_000_000) < 1e-15);
});

test("base58 encodes pubkeys", () => {
  assert.equal(base58(new Uint8Array(32)), "11111111111111111111111111111111");
});

test("velocity and eta", () => {
  const now = 1_000_000;
  const s = [0, 30, 60, 90].map((sec) => ({ t: now - 90_000 + sec * 1000, p: 10 + sec / 30 }));
  const v = velocityPctPerMin(s, now)!;
  assert.ok(Math.abs(v - 2) < 1e-9);
  assert.equal(etaSeconds(50, 2), 1500);
  assert.equal(etaSeconds(50, 0), null);
  assert.equal(velocityPctPerMin(s.slice(0, 1), now), null);
});

test("PUMPED/DUMPED rule", () => {
  assert.equal(verdict(0.2), "PUMPED");
  assert.equal(verdict(0), "DUMPED");
  assert.equal(verdict(-0.5), "DUMPED");
  assert.equal(verdict(null), null);
});

test("call grading", () => {
  const base = { createdAt: 1000, horizonS: 3600, now: 1000 + 90000 };
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.PUMPED, graduatedAt: 2000, ret1h: 0.3 })!.status, CALL_STATUS.WON);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.DUMPED, graduatedAt: 2000, ret1h: 0.3 })!.status, CALL_STATUS.LOST);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.DUMPED, graduatedAt: null, ret1h: null })!.status, CALL_STATUS.WON);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.PUMPED, graduatedAt: 2000, ret1h: null }), null);
  assert.equal(gradeCall({ ...base, now: 2000, kind: CALL_KIND.PUMPED, graduatedAt: null, ret1h: null }), null);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.GRAD_30M, horizonS: 1800, graduatedAt: 2500, ret1h: null })!.status, CALL_STATUS.WON);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.GRAD_30M, horizonS: 1800, graduatedAt: null, ret1h: null })!.status, CALL_STATUS.LOST);
  assert.equal(gradeCall({ ...base, kind: CALL_KIND.PUMPED, graduatedAt: 500, ret1h: 1 })!.status, CALL_STATUS.VOID);
});

test("likely score is transparent and bounded", () => {
  const good = likelyScore({ velocity: 6, sniperPct: 1, devBuyPct: 0, topHolderPct: 2, buyers5m: 30, sellers5m: 10, mintAuth: false, freezeAuth: false });
  assert.equal(good.call, "LIKELY PUMP");
  assert.equal(good.score, 50 + 15 + 10 + 5 + 0 + 3);
  const bad = likelyScore({ velocity: 0.1, sniperPct: 30, devBuyPct: 15, topHolderPct: 20, buyers5m: 2, sellers5m: 8, mintAuth: true, freezeAuth: true });
  assert.equal(bad.score, 0);
  assert.equal(bad.call, "LIKELY DUMP");
  const none = likelyScore({ velocity: null, sniperPct: null, devBuyPct: null, topHolderPct: null, buyers5m: null, sellers5m: null, mintAuth: null, freezeAuth: null });
  assert.equal(none.inputs, 0);
  assert.equal(none.score, 50);
});

test("budget kill-switch", () => {
  assert.equal(credits(1000, 5), 105);
  assert.equal(budgetLevel(100, 25000), "ok");
  assert.equal(budgetLevel(21000, 25000), "tight");
  assert.equal(budgetLevel(25000, 25000), "killed");
  assert.equal(channelAllowed("G5", "tight"), false);
  assert.equal(channelAllowed("G2", "tight"), true);
  assert.equal(channelAllowed("G3", "killed"), false);
  assert.equal(channelAllowed("G4", "killed"), true);
});

import { test } from "node:test";
import assert from "node:assert/strict";

// study.ts imports env.ts (requires env vars); provide dummies so the pure helpers can be tested offline
for (const k of ["COINGECKO_API_KEY", "HELIUS_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY", "GR_INGEST_SECRET"]) process.env[k] ??= "test";
const { priceAt, entryPrice, window } = await import("../src/study.ts");

type C = [number, number, number, number, number, number];
const g = 1_000_020; // graduation at second 20 of a minute
const m0 = Math.floor(g / 60) * 60;
const candles: C[] = [
  [m0, 1.0, 1.2, 0.9, 1.1, 10],
  [m0 + 60, 1.1, 1.5, 1.0, 1.4, 10],
  [m0 + 180, 1.4, 1.4, 0.5, 0.6, 10], // minute m0+120 had no trades
];

test("entry price = open of first candle at/after graduation minute", () => {
  assert.equal(entryPrice(candles, g), 1.0);
  assert.equal(entryPrice([[m0 + 3600, 2, 2, 2, 2, 1]], g), null); // first candle > 15 min later
});

test("price at horizon carries forward through empty minutes", () => {
  assert.equal(priceAt(candles, m0 + 60, 60), 1.1);
  assert.equal(priceAt(candles, m0 + 120, 60), 1.4);
  assert.equal(priceAt(candles, m0 + 180, 60), 1.4); // m0+120 empty -> previous close
  assert.equal(priceAt(candles, m0 + 240, 60), 0.6);
  assert.equal(priceAt(candles, m0 + 30, 60), null);
});

test("peak and drawdown relative to p0", () => {
  const w = window(candles, m0, m0 + 3600, 1.0);
  assert.ok(Math.abs(w.peak! - 0.5) < 1e-9);
  assert.ok(Math.abs(w.mdd! + 0.5) < 1e-9);
});

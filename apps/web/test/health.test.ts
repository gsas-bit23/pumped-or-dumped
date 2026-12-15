import test from "node:test";
import assert from "node:assert/strict";
import { publicHealth } from "../src/lib/health.ts";

test("publicHealth drops provider timing fields at any depth and keeps the rest", () => {
  const kept = {
    status: "ok",
    at: "2026-12-15T00:00:00Z",
    sol_usd: null,
    sockets: { helius: { state: "open", last_msg_s: 1, last_stall_at: null, stalls: [{ reason: "silent", silent_s: 9 }] } },
    calls: { lastError: null, lastSyncAt: null },
    cg_key: { used: 1, remaining: 2 },
  };
  const out = publicHealth({
    ...kept,
    graduations: { both: 1, helius: 2, coingecko: 3, helius_first: 1, coingecko_first: 0, lag_ms_p50: 5, lag_ms_p90: 9 },
    watch: { pools: 1, matched: 4, trade_lag_ms_p50: 5, trade_lag_ms_p90: 9, lags: [1] },
    extra: [{ lag_ms: 1, first_source: "x", heliusFirst: 1, cgFirst: 0, latency: {}, lead_ms: 2, n: 1 }],
  });
  assert.deepEqual(out, {
    ...kept,
    graduations: { both: 1, helius: 2, coingecko: 3 },
    watch: { pools: 1, matched: 4 },
    extra: [{ n: 1 }],
  });
  assert.equal(publicHealth(null), null);
});

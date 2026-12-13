// POD worker: holds the CoinGecko + Helius sockets, writes to Supabase, serves /health.
import http from "node:http";
import { env, log } from "./env.ts";
import { CgSocket } from "./cg-ws.ts";
import { heliusStd, heliusAtlas } from "./helius.ts";
import { dasLoop } from "./enrich.ts";
import * as radar from "./radar.ts";
import * as grads from "./graduations.ts";
import * as watch from "./watch.ts";
import * as usage from "./usage.ts";
import { cg } from "./cg-rest.ts";
import { kvSet, rpc } from "./db.ts";
import { startStudy, studyStats } from "./study.ts";
import { startCalls, callStats } from "./calls.ts";

let stopping = false;
const startedAt = Date.now();
let solUsd: number | null = null;
let keyInfo: unknown = null;

const cgws = new CgSocket((m, rx) => {
  switch (m._ch) {
    case "G4":
      if (m.n !== "solana") return;
      if (m.ty === "launchpad_new") radar.onLaunch(m, rx);
      else if (m.ty === "launchpad_graduated") grads.cgSaw(m, rx);
      return;
    case "G5":
      return radar.onPoolStats(m);
    case "G2":
      return watch.onTrade(m, rx);
    case "G3":
      return watch.onCandle(m);
  }
});

grads.configureGraduations(radar.facts, (mint, at) => radar.markGraduated(mint, at));

function every(ms: number, name: string, fn: () => Promise<unknown> | unknown) {
  let busy = false;
  const h = setInterval(async () => {
    if (busy || stopping) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      log(`loop ${name} failed`, (e as Error).message);
    } finally {
      busy = false;
    }
  }, ms);
  timers.push(h);
}
const timers: NodeJS.Timeout[] = [];

const q = (a: number[], f: number) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(s.length * f))];
};

function health() {
  const t = usage.totals();
  return {
    status: cgws.state === "open" && heliusStd.state === "open" && heliusAtlas.state === "open" ? "ok" : "degraded",
    uptime_s: Math.round((Date.now() - startedAt) / 1000),
    sockets: {
      coingecko: cgws.health(),
      helius: heliusStd.health(),
      helius_atlas: heliusAtlas.health(),
    },
    rates_per_s: usage.rates(),
    credits_today: usage.creditsToday(),
    daily_cap: env.dailyCreditCap,
    budget_level: usage.level(),
    totals_since_start: t,
    radar: { ...radar.radarStats, in_memory: radar.toks.size, tracked: [...radar.toks.values()].filter((x) => x.tracked).length },
    graduations: {
      helius: grads.gradStats.helius, coingecko: grads.gradStats.cg, both: grads.gradStats.both,
      helius_first: grads.gradStats.heliusFirst, coingecko_first: grads.gradStats.cgFirst,
      lag_ms_p50: q(grads.gradStats.lags, 0.5), lag_ms_p90: q(grads.gradStats.lags, 0.9),
    },
    watch: { pools: watch.watchStats.pools, trades: watch.watchStats.trades, candles: watch.watchStats.candles, matched: watch.watchStats.matched, trade_lag_ms_p50: q(watch.watchStats.lags, 0.5), trade_lag_ms_p90: q(watch.watchStats.lags, 0.9) },
    study: studyStats,
    calls: callStats,
    sol_usd: solUsd,
    cg_key: keyInfo,
    at: new Date().toISOString(),
  };
}

async function refreshSol() {
  const r = await cg<any>("/simple/price?ids=solana&vs_currencies=usd", "simple_price", { essential: true });
  if (r?.solana?.usd) solUsd = r.solana.usd;
}
async function checkKey() {
  const r = await cg<any>("/key", "key", { essential: true });
  if (r) {
    keyInfo = { used: r.current_total_monthly_calls, remaining: r.current_remaining_monthly_calls, checked_at: new Date().toISOString() };
    log("cg key usage", keyInfo);
    await kvSet("cg_key", keyInfo);
  }
}

async function main() {
  log("POD worker starting", { maxTracked: env.maxTracked, maxG5: env.maxG5, cap: env.dailyCreditCap });
  await usage.refreshToday();
  cgws.start();
  heliusStd.start();
  heliusAtlas.start();
  grads.startMigrationWatch();
  void dasLoop(() => stopping);
  usage.onLevelChange(() => {
    radar.syncG5(cgws);
    void watch.syncWatch(cgws);
  });
  await refreshSol();
  void checkKey();

  every(5_000, "sweep", radar.sweep);
  every(10_000, "retrack", () => {
    radar.retrack();
    radar.syncG5(cgws);
  });
  every(30_000, "gc", () => {
    radar.gc();
    grads.gcGraduations();
  });
  every(4_000, "enrich", radar.enrichPass);
  every(3_000, "flushTokens", radar.flushTokens);
  every(2_000, "frame", () =>
    radar.publishFrame(radar.frame(solUsd, { grads: grads.gradStats.helius + grads.gradStats.cg - grads.gradStats.both, creditsToday: usage.creditsToday(), level: usage.level() })),
  );
  every(10_000, "labelLaunchpads", grads.labelLaunchpads);
  every(3_000, "watch", () => watch.syncWatch(cgws));
  every(1_000, "flushWatch", watch.flushWatch);
  every(30_000, "usage", usage.flushUsage);
  every(15_000, "health", () => kvSet("health", health()));
  every(5 * 60_000, "sol", refreshSol);
  every(60 * 60_000, "key", checkKey);
  every(10 * 60_000, "prune", async () => log("prune", await rpc("pod_prune", { secret: env.ingestSecret })));
  startStudy(() => stopping);
  startCalls(() => stopping);

  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/health")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(health()));
      return;
    }
    if (env.debugStall && req.method === "POST" && req.url?.startsWith("/debug/stall")) {
      const ip = req.socket.remoteAddress ?? "";
      if (ip !== "127.0.0.1" && ip !== "::1" && ip !== "::ffff:127.0.0.1") {
        res.writeHead(403, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "localhost only" }));
        return;
      }
      const u = new URL(req.url, "http://127.0.0.1");
      const which = u.searchParams.get("socket") ?? "coingecko";
      const target = which === "coingecko" ? cgws : which === "helius" ? heliusStd : which === "helius_atlas" ? heliusAtlas : null;
      if (!target) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "unknown socket" }));
        return;
      }
      const triggered = target.forceStall();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, socket: which, triggered }));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(env.port, () => log("health on :" + env.port));

  const shutdown = async (sig: string) => {
    if (stopping) return;
    stopping = true;
    log("shutdown", sig);
    timers.forEach(clearInterval);
    try {
      await Promise.race([Promise.all([radar.flushTokens(), watch.flushWatch(), usage.flushUsage()]), new Promise((r) => setTimeout(r, 8000))]);
    } catch {}
    cgws.stop();
    heliusStd.stop();
    heliusAtlas.stop();
    server.close();
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

process.on("unhandledRejection", (e) => log("unhandledRejection", (e as Error)?.message ?? e));
main().catch((e) => {
  log("fatal", e);
  process.exit(1);
});

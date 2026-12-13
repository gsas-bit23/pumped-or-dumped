import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer, type WebSocket } from "ws";

// Provide dummy env vars so worker modules can be imported offline in tests
for (const k of ["COINGECKO_API_KEY", "HELIUS_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY", "GR_INGEST_SECRET"]) {
  process.env[k] ??= "test";
}

const { CgSocket } = await import("../src/cg-ws.ts");
const { HeliusSocket } = await import("../src/helius.ts");

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, timeoutMs = 4000, stepMs = 20) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (cond()) return;
    await wait(stepMs);
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms`);
}

function startFakeServer(opts: { autoPong?: boolean } = {}): Promise<{ wss: WebSocketServer; url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ host: "127.0.0.1", port: 0, autoPong: opts.autoPong ?? true });
    wss.on("listening", () => {
      const addr = wss.address();
      if (!addr || typeof addr === "string") throw new Error("unexpected address");
      resolve({
        wss,
        url: `ws://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((res) => {
            for (const c of wss.clients) c.terminate();
            wss.close(() => res());
          }),
      });
    });
  });
}

test("CgSocket keeps alive on protocol pings, detects stall, terminates, reconnects once, and resubscribes G4/G5/G2/G3", async () => {
  const srv = await startFakeServer();
  let connCount = 0;
  let maxConcurrent = 0;
  let activeConns = 0;
  const perConnSubs: { g4Filter: boolean; pools: Record<string, string[]>; g3Extra: Record<string, unknown> }[] = [];
  let serverPings: NodeJS.Timeout | null = null;
  const receivedData: any[] = [];

  srv.wss.on("connection", (ws: WebSocket) => {
    const idx = connCount++;
    activeConns++;
    maxConcurrent = Math.max(maxConcurrent, activeConns);
    const rec = { g4Filter: false, pools: {} as Record<string, string[]>, g3Extra: {} as Record<string, unknown> };
    perConnSubs.push(rec);

    ws.send(JSON.stringify({ type: "welcome" }));

    // On conn 0: send protocol pings for 300ms (proving protocol ping keeps socket alive past stallMs=250ms),
    // then go completely silent while keeping the socket open!
    if (idx === 0) {
      let sent = 0;
      serverPings = setInterval(() => {
        if (ws.readyState !== ws.OPEN) return;
        sent++;
        if (sent <= 4) ws.ping();
        else if (serverPings) {
          clearInterval(serverPings);
          serverPings = null;
        }
      }, 80);
    }

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.command === "subscribe") {
        ws.send(JSON.stringify({ type: "confirm_subscription", identifier: msg.identifier }));
        return;
      }
      if (msg.command === "message") {
        const ch = JSON.parse(msg.identifier).channel as string;
        const data = JSON.parse(msg.data);
        if (ch === "OnchainNewToken" && data.action === "set_filter") {
          rec.g4Filter = true;
          ws.send(JSON.stringify({ c: "G4", n: "solana", ty: "launchpad_new", conn: idx }));
        } else if (data.action === "set_pools") {
          rec.pools[ch] = data["network_id:pool_addresses"];
          if (ch === "OnchainOHLCV") rec.g3Extra = { interval: data.interval, token: data.token };
        }
      }
    });

    ws.on("close", () => {
      activeConns--;
      if (idx === 0 && serverPings) {
        clearInterval(serverPings);
        serverPings = null;
      }
    });
  });

  const cg = new CgSocket((m) => receivedData.push(m), {
    url: () => srv.url,
    stallMs: 250,
    checkIntervalMs: 50,
    initialBackoffMs: 60,
    maxBackoffMs: 300,
    terminateFallbackMs: 300,
  });

  try {
    cg.setPools("G5", ["poolG5a", "poolG5b"]);
    cg.setPools("G2", ["poolG2a"]);
    cg.setPools("G3", ["poolG3a"]);
    cg.start();

    // Wait for initial connection + all subscriptions confirmed
    await waitFor(() => perConnSubs.length === 1 && perConnSubs[0].g4Filter && !!perConnSubs[0].pools.OnchainPoolStats && !!perConnSubs[0].pools.OnchainTrade && !!perConnSubs[0].pools.OnchainOHLCV);

    // Wait while protocol pings are flowing (~280ms > stallMs=250ms): must NOT stall yet
    await wait(280);
    assert.equal(cg.watchdogReconnects, 0, "protocol pings should prevent false stall");
    assert.equal(cg.pings >= 2, true, "should count server protocol pings");

    // Now pings stop -> watchdog should detect stall, terminate, reconnect ONCE, and resubscribe everything
    await waitFor(() => connCount === 2 && perConnSubs[1]?.g4Filter && !!perConnSubs[1]?.pools.OnchainPoolStats && !!perConnSubs[1]?.pools.OnchainTrade && !!perConnSubs[1]?.pools.OnchainOHLCV, 4000);

    // Give a brief moment to make sure no duplicate connections were spawned
    await wait(150);

    assert.equal(connCount, 2, "should reconnect exactly once");
    assert.equal(maxConcurrent, 1, "must never open duplicate concurrent connections");
    assert.equal(cg.state, "open");
    assert.equal(cg.connects, 2);
    assert.equal(cg.reconnects, 1);
    assert.equal(cg.watchdogReconnects, 1);
    assert.ok(cg.lastStallAt && !Number.isNaN(Date.parse(cg.lastStallAt)), "last_stall_at must be valid ISO timestamp");
    assert.equal(cg.stalls.length, 1);
    assert.equal(cg.stalls[0].reason, "silent");

    // Verify every channel was resubscribed on conn 1
    assert.equal(perConnSubs[1].g4Filter, true);
    assert.deepEqual(perConnSubs[1].pools.OnchainPoolStats, ["solana:poolG5a", "solana:poolG5b"]);
    assert.deepEqual(perConnSubs[1].pools.OnchainTrade, ["solana:poolG2a"]);
    assert.deepEqual(perConnSubs[1].pools.OnchainOHLCV, ["solana:poolG3a"]);
    assert.deepEqual(perConnSubs[1].g3Extra, { interval: "1s", token: "base" });
    assert.ok(receivedData.some((m) => m.conn === 1), "must receive data on reconnected socket");

    // Verify /health shape
    const h = cg.health();
    assert.equal(h.state, "open");
    assert.equal(h.reconnects, 1);
    assert.equal(h.watchdog_reconnects, 1);
    assert.equal(h.last_stall_at, cg.lastStallAt);
    assert.equal(typeof h.last_msg_s, "number");
    assert.equal(h.stalls.length, 1);
    assert.deepEqual(h.subs, { G4: 1, G5: 2, G2: 1, G3: 1 });
  } finally {
    if (serverPings) clearInterval(serverPings);
    cg.stop();
    await srv.close();
  }
});

test("HeliusSocket stays alive on pongs when idle, detects stall when pongs stop, reconnects once, and resubscribes", async () => {
  const srv = await startFakeServer({ autoPong: false });
  let connCount = 0;
  let activeConns = 0;
  let maxConcurrent = 0;
  let respondToPings = true;
  let nextSubId = 100;
  const subsPerConn: string[][] = [];
  const notifications: { key: string; conn: number }[] = [];

  srv.wss.on("connection", (ws: WebSocket) => {
    const idx = connCount++;
    activeConns++;
    maxConcurrent = Math.max(maxConcurrent, activeConns);
    const methods: string[] = [];
    subsPerConn.push(methods);

    ws.on("ping", (data) => {
      if (respondToPings && ws.readyState === ws.OPEN) {
        ws.pong(data);
      }
    });

    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.method === "logsSubscribe" || m.method === "accountSubscribe" || m.method === "transactionSubscribe") {
        methods.push(m.method);
        const subId = nextSubId++;
        ws.send(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: subId }));
        // Send one notification after resubscribe on conn 1 to prove notification routing works
        if (idx === 1) {
          ws.send(JSON.stringify({ jsonrpc: "2.0", method: "notification", params: { subscription: subId, result: { conn: idx, method: m.method } } }));
        }
      }
    });

    ws.on("close", () => {
      activeConns--;
    });
  });

  const hs = new HeliusSocket("helius-test", () => srv.url, "test", {
    stallMs: 260,
    checkIntervalMs: 50,
    pingIntervalMs: 80,
    initialBackoffMs: 60,
    maxBackoffMs: 300,
    terminateFallbackMs: 300,
  });

  try {
    hs.subscribe("logs:migration", "logsSubscribe", [{ mentions: ["auth"] }], "logsUnsubscribe", (d) => notifications.push({ key: "logs", conn: d.conn }));
    hs.subscribe("acct:curve1", "accountSubscribe", ["curve1"], "accountUnsubscribe", (d) => notifications.push({ key: "acct", conn: d.conn }));
    hs.start();

    await waitFor(() => subsPerConn[0]?.length === 2);

    // Stay completely idle (0 JSON messages) for > stallMs while pongs are answered: must NOT stall!
    await wait(340);
    assert.equal(hs.watchdogReconnects, 0, "pongs must keep idle Helius socket alive");
    assert.equal(hs.connects, 1);
    assert.ok(hs.pongs >= 2, `expected >= 2 pongs, got ${hs.pongs}`);

    // Now blackhole pings (simulate frozen peer / half-open TCP): watchdog must terminate and reconnect
    respondToPings = false;
    await waitFor(() => connCount === 2 && subsPerConn[1]?.length === 2, 4000);
    respondToPings = true;
    await wait(120);

    assert.equal(connCount, 2, "must reconnect once");
    assert.equal(maxConcurrent, 1, "must never open duplicate connections");
    assert.equal(hs.state, "open");
    assert.equal(hs.connects, 2);
    assert.equal(hs.reconnects, 1);
    assert.equal(hs.watchdogReconnects, 1);
    assert.ok(hs.lastStallAt && !Number.isNaN(Date.parse(hs.lastStallAt)));
    assert.equal(hs.stalls.length, 1);
    assert.equal(hs.stalls[0].reason, "silent");
    assert.deepEqual([...subsPerConn[1]].sort(), ["accountSubscribe", "logsSubscribe"]);
    assert.equal(notifications.length, 2, "notifications must flow after resubscribe");

    const h = hs.health();
    assert.equal(h.reconnects, 1);
    assert.equal(h.watchdog_reconnects, 1);
    assert.equal(h.subs, 2);
    assert.equal(typeof h.last_msg_s, "number");
    assert.equal(h.stalls.length, 1);
  } finally {
    hs.stop();
    await srv.close();
  }
});

test("HeliusSocket exponential backoff caps at maxBackoffMs and forceStall triggers single reconnect", async () => {
  const srv = await startFakeServer();
  const connectTimes: number[] = [];
  let dropCount = 0;

  srv.wss.on("connection", (ws: WebSocket) => {
    connectTimes.push(Date.now());
    // Close first 3 connections immediately before open settles, or right after connect, to exercise backoff
    if (dropCount < 3) {
      dropCount++;
      ws.close(1011, "simulated server restart");
      return;
    }
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.id != null) ws.send(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: 42 }));
    });
  });

  // Note: because server calls ws.close() AFTER handshake, client sees open then close,
  // which resets backoff on open. To test backoff growth across consecutive failed connects,
  // also verify a refused port below; here verify forceStall() + maxStallHistory cap!
  const hs = new HeliusSocket("helius-manual", () => srv.url, "manual", {
    stallMs: 60_000,
    checkIntervalMs: 5_000,
    pingIntervalMs: 0,
    initialBackoffMs: 40,
    maxBackoffMs: 120,
    maxStallHistory: 2,
  });

  try {
    hs.start();
    await waitFor(() => connectTimes.length === 4 && hs.state === "open", 4000);
    assert.equal(hs.reconnects, 3);
    assert.equal(hs.watchdogReconnects, 0, "server-initiated closes are not watchdog stalls");

    // Trigger 3 manual stalls -> stalls history should cap at maxStallHistory=2
    for (let i = 1; i <= 3; i++) {
      const prevConnects = hs.connects;
      assert.equal(hs.forceStall(), true);
      // Calling forceStall again immediately while stallInFlight must be ignored (no duplicate reconnect)
      assert.equal(hs.forceStall(), false);
      await waitFor(() => hs.connects === prevConnects + 1 && hs.state === "open", 2000);
    }

    assert.equal(hs.watchdogReconnects, 3);
    assert.equal(hs.reconnects, 6);
    assert.equal(hs.stalls.length, 2, "stalls list should be bounded to maxStallHistory");
    assert.equal(hs.stalls[1].reason, "manual");
  } finally {
    hs.stop();
    await srv.close();
  }
});

test("CgSocket backs off exponentially and caps at maxBackoffMs when endpoint is unreachable", async () => {
  // Bind and immediately close a server to get an unused localhost port that returns ECONNREFUSED
  const srv = await startFakeServer();
  const deadUrl = srv.url;
  await srv.close();

  const attemptTimes: number[] = [];
  const cg = new CgSocket(() => {}, {
    url: () => {
      attemptTimes.push(Date.now());
      return deadUrl;
    },
    stallMs: 60_000,
    checkIntervalMs: 5_000,
    initialBackoffMs: 40,
    maxBackoffMs: 120,
  });

  try {
    cg.start();
    await waitFor(() => attemptTimes.length >= 5, 4000);
    cg.stop();

    const gaps = attemptTimes.slice(1).map((t, i) => t - attemptTimes[i]);
    // Expected delays: ~40ms, ~80ms, ~120ms, ~120ms (capped)
    assert.ok(gaps[1] > gaps[0], `second gap (${gaps[1]}ms) should exceed first (${gaps[0]}ms)`);
    assert.ok(gaps[2] >= 95, `third gap (${gaps[2]}ms) should approach cap 120ms`);
    assert.ok(gaps[3] < 240, `fourth gap (${gaps[3]}ms) should remain capped near 120ms`);
    assert.equal(cg.watchdogReconnects, 0);
    assert.ok(cg.reconnects >= 4);
  } finally {
    cg.stop();
  }
});

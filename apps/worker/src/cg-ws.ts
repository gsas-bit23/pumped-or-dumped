// One CoinGecko WebSocket. G4 always on; G5/G2/G3 pool sets are managed by callers (diffed set_pools/unset_pools).
// Includes a silence/connect watchdog that force-terminates stalled sockets, reconnects once with exponential backoff
// (capped at 30 s), and resubscribes G4 filter + G5/G2/G3 pool sets.
import WebSocket from "ws";
import { CG_WS, env, log } from "./env.ts";
import { countWs } from "./usage.ts";

type Chan = "OnchainNewToken" | "OnchainPoolStats" | "OnchainTrade" | "OnchainOHLCV";
const CODE: Record<Chan, string> = { OnchainNewToken: "G4", OnchainPoolStats: "G5", OnchainTrade: "G2", OnchainOHLCV: "G3" };
const ident = (c: Chan) => JSON.stringify({ channel: c });

export type CgHandler = (m: any, rxMs: number) => void;

export interface StallEvent {
  at: string;
  silent_s: number;
  reason: "silent" | "connect_timeout" | "manual";
}

export interface CgSocketOpts {
  url?: () => string;
  stallMs?: number;
  checkIntervalMs?: number;
  pingIntervalMs?: number;
  connectTimeoutMs?: number;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  terminateFallbackMs?: number;
  maxStallHistory?: number;
}

const DEFAULTS = {
  stallMs: 90_000,
  checkIntervalMs: 10_000,
  pingIntervalMs: 0, // CoinGecko sends server pings every ~10s; any frame resets lastMsgAt
  connectTimeoutMs: 20_000,
  initialBackoffMs: 1_000,
  maxBackoffMs: 30_000,
  terminateFallbackMs: 2_000,
  maxStallHistory: 10,
};

export class CgSocket {
  ws: WebSocket | null = null;
  state: "connecting" | "open" | "closed" = "closed";
  lastMsgAt = 0;
  connects = 0;
  reconnects = 0;
  watchdogReconnects = 0;
  lastStallAt: string | null = null;
  stalls: StallEvent[] = [];
  pings = 0;
  pongs = 0;

  private opts: Required<Omit<CgSocketOpts, "url">> & { url: () => string };
  private backoff: number;
  private connectStartedAt = 0;
  private stallInFlight = false;
  private confirmed = new Set<Chan>();
  private subscribing = new Set<Chan>();
  private live: Record<Exclude<Chan, "OnchainNewToken">, Set<string>> = {
    OnchainPoolStats: new Set(),
    OnchainTrade: new Set(),
    OnchainOHLCV: new Set(),
  };
  private want: Record<Exclude<Chan, "OnchainNewToken">, Set<string>> = {
    OnchainPoolStats: new Set(),
    OnchainTrade: new Set(),
    OnchainOHLCV: new Set(),
  };
  private stopped = false;
  private watchdog: NodeJS.Timeout | null = null;
  private pinger: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private terminateFallbackTimer: NodeJS.Timeout | null = null;
  private activeClose: ((code: number) => void) | null = null;

  private onData: CgHandler;
  constructor(onData: CgHandler, opts: CgSocketOpts = {}) {
    this.onData = onData;
    this.opts = {
      ...DEFAULTS,
      ...opts,
      url: opts.url ?? (() => `${CG_WS}?x_cg_pro_api_key=${env.cgKey}`),
    };
    this.backoff = this.opts.initialBackoffMs;
  }

  start() {
    this.stopped = false;
    this.connect();
    this.watchdog = setInterval(() => this.checkStall(), this.opts.checkIntervalMs);
    if (this.opts.pingIntervalMs > 0) {
      this.pinger = setInterval(() => {
        if (!this.stopped && this.state === "open" && this.ws?.readyState === WebSocket.OPEN) {
          try {
            this.ws.ping();
          } catch {}
        }
      }, this.opts.pingIntervalMs);
    }
  }

  stop() {
    this.stopped = true;
    if (this.watchdog) {
      clearInterval(this.watchdog);
      this.watchdog = null;
    }
    if (this.pinger) {
      clearInterval(this.pinger);
      this.pinger = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.terminateFallbackTimer) {
      clearTimeout(this.terminateFallbackTimer);
      this.terminateFallbackTimer = null;
    }
    const ws = this.ws;
    this.ws = null;
    this.activeClose = null;
    this.state = "closed";
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) ws.close();
        else ws.terminate();
      } catch {}
    }
  }

  /** Trigger the watchdog stall path manually (used by gated localhost debug hook / tests). */
  forceStall(): boolean {
    if (this.stopped || !this.ws || this.stallInFlight) return false;
    const silentMs = this.lastMsgAt ? Date.now() - this.lastMsgAt : 0;
    this.triggerWatchdogTerminate(this.ws, silentMs, "manual");
    return true;
  }

  lastMsgSeconds(): number | null {
    return this.lastMsgAt ? Math.max(0, Math.round((Date.now() - this.lastMsgAt) / 1000)) : null;
  }

  health() {
    return {
      state: this.state,
      last_msg_s: this.lastMsgSeconds(),
      subs: this.subs(),
      pongs: this.pongs,
      connects: this.connects,
      reconnects: this.reconnects,
      watchdog_reconnects: this.watchdogReconnects,
      last_stall_at: this.lastStallAt,
      stalls: [...this.stalls],
    };
  }

  private checkStall() {
    if (this.stopped || !this.ws || this.stallInFlight) return;
    const now = Date.now();
    if (this.state === "open") {
      const silentMs = now - this.lastMsgAt;
      if (silentMs > this.opts.stallMs) {
        this.triggerWatchdogTerminate(this.ws, silentMs, "silent");
      }
    } else if (this.state === "connecting") {
      const elapsed = now - this.connectStartedAt;
      if (elapsed > this.opts.connectTimeoutMs) {
        this.triggerWatchdogTerminate(this.ws, elapsed, "connect_timeout");
      }
    }
  }

  private triggerWatchdogTerminate(ws: WebSocket, silentMs: number, reason: StallEvent["reason"]) {
    if (this.stopped || this.ws !== ws || this.stallInFlight) return;
    this.stallInFlight = true;
    const now = Date.now();
    const silentS = Math.round(silentMs / 1000);
    const at = new Date(now).toISOString();
    this.watchdogReconnects++;
    this.lastStallAt = at;
    this.stalls.push({ at, silent_s: silentS, reason });
    if (this.stalls.length > this.opts.maxStallHistory) {
      this.stalls.splice(0, this.stalls.length - this.opts.maxStallHistory);
    }
    log(`cg ws stall (${reason}, silent ${silentS}s), terminating`);
    try {
      ws.terminate();
    } catch (e) {
      log("cg ws terminate error", (e as Error).message);
    }
    // Safety net if terminate() somehow does not emit 'close' promptly; guarded so close runs at most once
    if (this.terminateFallbackTimer) clearTimeout(this.terminateFallbackTimer);
    this.terminateFallbackTimer = setTimeout(() => {
      this.terminateFallbackTimer = null;
      if (this.ws === ws && !this.stopped) {
        this.activeClose?.(1006);
      }
    }, this.opts.terminateFallbackMs);
    this.terminateFallbackTimer.unref?.();
  }

  private scheduleReconnect(code: number) {
    if (this.stopped || this.reconnectTimer) return;
    const delay = this.backoff;
    this.reconnects++;
    this.backoff = Math.min(this.opts.maxBackoffMs, this.backoff * 2);
    log("cg ws closed", code, "reconnect in", delay);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private connect() {
    if (this.stopped) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const prev = this.ws;
    if (prev) {
      this.ws = null;
      this.activeClose = null;
      try {
        prev.terminate();
      } catch {}
    }

    this.state = "connecting";
    this.connectStartedAt = Date.now();
    this.stallInFlight = false;
    this.confirmed.clear();
    this.subscribing.clear();
    for (const s of Object.values(this.live)) s.clear();

    const ws = new WebSocket(this.opts.url(), { handshakeTimeout: this.opts.connectTimeoutMs });
    this.ws = ws;
    let handledClose = false;

    const finalizeClose = (code: number) => {
      if (handledClose) return;
      handledClose = true;
      if (this.ws !== ws) return;
      if (this.terminateFallbackTimer) {
        clearTimeout(this.terminateFallbackTimer);
        this.terminateFallbackTimer = null;
      }
      this.ws = null;
      this.activeClose = null;
      this.state = "closed";
      this.stallInFlight = false;
      if (this.stopped) return;
      this.scheduleReconnect(code);
    };
    this.activeClose = finalizeClose;

    ws.on("open", () => {
      if (this.ws !== ws) {
        try {
          ws.terminate();
        } catch {}
        return;
      }
      this.state = "open";
      this.connects++;
      this.lastMsgAt = Date.now();
      this.backoff = this.opts.initialBackoffMs;
      log("cg ws open");
      this.subscribeChannel("OnchainNewToken");
      for (const c of Object.keys(this.want) as Exclude<Chan, "OnchainNewToken">[]) {
        if (this.want[c].size) this.subscribeChannel(c);
      }
    });

    ws.on("ping", () => {
      if (this.ws !== ws) return;
      this.lastMsgAt = Date.now();
      this.pings++;
    });

    ws.on("pong", () => {
      if (this.ws !== ws) return;
      this.lastMsgAt = Date.now();
      this.pongs++;
    });

    ws.on("message", (buf) => {
      if (this.ws !== ws) return;
      const rx = Date.now();
      this.lastMsgAt = rx;
      let m: any;
      try {
        m = JSON.parse(buf.toString());
      } catch {
        return;
      }
      const ch = m.c && typeof m.c === "string" && m.c.startsWith("G") ? m.c : m.ch;
      if (ch === "G4" || ch === "G2" || ch === "G3" || ch === "G5") {
        countWs(ch);
        this.onData({ ...m, _ch: ch }, rx);
        return;
      }
      if (m.type === "ping" || m.type === "welcome") return;
      if (m.type === "confirm_subscription") {
        let c: Chan;
        try {
          c = JSON.parse(m.identifier).channel as Chan;
        } catch {
          return;
        }
        this.subscribing.delete(c);
        this.confirmed.add(c);
        if (c === "OnchainNewToken") {
          this.send({
            command: "message",
            identifier: ident(c),
            data: JSON.stringify({ network_ids: ["solana"], event_types: ["launchpad_new", "launchpad_graduated"], action: "set_filter" }),
          });
        } else {
          this.sync(c);
        }
        return;
      }
      if (m.code && m.code !== 2000 && m.code !== 3000) log("cg ws ctl", m);
    });

    ws.on("close", (code) => finalizeClose(code));
    ws.on("error", (e) => {
      log("cg ws error", e.message);
      if (this.ws === ws && ws.readyState === WebSocket.CLOSED) {
        finalizeClose(1006);
      }
    });
  }

  private subscribeChannel(c: Chan) {
    if (this.confirmed.has(c) || this.subscribing.has(c)) return;
    this.subscribing.add(c);
    this.send({ command: "subscribe", identifier: ident(c) });
  }

  private send(o: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o));
  }

  /** Desired pool set for a channel; changes are applied as set_pools / unset_pools diffs. */
  setPools(ch: "G5" | "G2" | "G3", pools: Iterable<string>) {
    const c = (Object.keys(CODE) as Chan[]).find((k) => CODE[k] === ch) as Exclude<Chan, "OnchainNewToken">;
    this.want[c] = new Set([...pools].slice(0, 100));
    if (this.state !== "open") return;
    if (!this.confirmed.has(c)) {
      if (this.want[c].size) this.subscribeChannel(c);
      return;
    }
    this.sync(c);
  }

  private sync(c: Chan) {
    if (c === "OnchainNewToken") return;
    const want = this.want[c],
      live = this.live[c];
    const add = [...want].filter((p) => !live.has(p));
    const del = [...live].filter((p) => !want.has(p));
    const extra = c === "OnchainOHLCV" ? { interval: "1s", token: "base" } : {};
    if (del.length) {
      this.send({ command: "message", identifier: ident(c), data: JSON.stringify({ "network_id:pool_addresses": del.map((p) => "solana:" + p), ...extra, action: "unset_pools" }) });
      for (const p of del) live.delete(p);
    }
    if (add.length) {
      this.send({ command: "message", identifier: ident(c), data: JSON.stringify({ "network_id:pool_addresses": add.map((p) => "solana:" + p), ...extra, action: "set_pools" }) });
      for (const p of add) live.add(p);
    }
  }

  subs() {
    return { G4: this.confirmed.has("OnchainNewToken") ? 1 : 0, G5: this.live.OnchainPoolStats.size, G2: this.live.OnchainTrade.size, G3: this.live.OnchainOHLCV.size };
  }
}

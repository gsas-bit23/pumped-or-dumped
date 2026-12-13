// Helius mainnet: JSON-RPC (read-only) + standard WebSocket (accountSubscribe / logsSubscribe) + Enhanced WS.
// Each socket runs a ping + silence/connect watchdog that force-terminates stalled sockets, reconnects once with
// exponential backoff (capped at 30 s), and resubscribes all active subscriptions.
import WebSocket from "ws";
import { HELIUS_RPC, HELIUS_WS, HELIUS_ATLAS_WS, log, sleep } from "./env.ts";
import { countHelius } from "./usage.ts";
import type { StallEvent } from "./cg-ws.ts";

export async function hrpc<T = any>(method: string, params: unknown, timeoutMs = 20_000): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    countHelius("rpc:" + method);
    try {
      const r = await fetch(HELIUS_RPC(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.status === 429) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      const j = (await r.json()) as any;
      if (j.error) {
        if (attempt < 2 && /rate|busy|timeout/i.test(j.error.message ?? "")) {
          await sleep(800);
          continue;
        }
        log("helius rpc error", method, j.error.message);
        return null;
      }
      return j.result as T;
    } catch (e) {
      if (attempt === 2) log("helius rpc fail", method, (e as Error).message);
      await sleep(500);
    }
  }
  return null;
}

export interface AccountInfo {
  owner: string;
  data: Buffer;
}
export async function getMultipleAccounts(keys: string[]): Promise<(AccountInfo | null)[]> {
  const out: (AccountInfo | null)[] = [];
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    const r = await hrpc<{ value: ({ owner: string; data: [string, string] } | null)[] }>("getMultipleAccounts", [chunk, { encoding: "base64", commitment: "confirmed" }]);
    if (!r) {
      out.push(...chunk.map(() => null));
      continue;
    }
    out.push(...r.value.map((v) => (v ? { owner: v.owner, data: Buffer.from(v.data[0], "base64") } : null)));
  }
  return out;
}

type Notify = (data: any, rxMs: number) => void;
interface Sub {
  key: string;
  method: string;
  params: unknown[];
  unsub: string;
  notify: Notify;
  id?: number;
}

export interface HeliusSocketOpts {
  stallMs?: number;
  checkIntervalMs?: number;
  pingIntervalMs?: number;
  connectTimeoutMs?: number;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  terminateFallbackMs?: number;
  maxStallHistory?: number;
}

const DEFAULTS: Required<HeliusSocketOpts> = {
  stallMs: 90_000,
  checkIntervalMs: 10_000,
  pingIntervalMs: 25_000,
  connectTimeoutMs: 20_000,
  initialBackoffMs: 1_000,
  maxBackoffMs: 30_000,
  terminateFallbackMs: 2_000,
  maxStallHistory: 10,
};

/** Resubscribing JSON-RPC websocket (works for both standard and atlas endpoints). */
export class HeliusSocket {
  ws: WebSocket | null = null;
  state: "connecting" | "open" | "closed" = "closed";
  lastMsgAt = 0;
  msgs = 0;
  bytes = 0;
  pings = 0;
  pongs = 0;
  connects = 0;
  reconnects = 0;
  watchdogReconnects = 0;
  lastStallAt: string | null = null;
  stalls: StallEvent[] = [];

  private opts: Required<HeliusSocketOpts>;
  private backoff: number;
  private connectStartedAt = 0;
  private stallInFlight = false;
  private seq = 1;
  private subs = new Map<string, Sub>();
  private pending = new Map<number, { key: string; unsub: string }>();
  private bySubId = new Map<number, string>();
  private pinger: NodeJS.Timeout | null = null;
  private watchdog: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private terminateFallbackTimer: NodeJS.Timeout | null = null;
  private activeClose: ((code: number) => void) | null = null;
  private stopped = false;

  private name: string;
  private url: () => string;
  private label: string;
  constructor(name: string, url: () => string, label: string, opts: HeliusSocketOpts = {}) {
    this.name = name;
    this.url = url;
    this.label = label;
    this.opts = { ...DEFAULTS, ...opts };
    this.backoff = this.opts.initialBackoffMs;
  }

  start() {
    this.stopped = false;
    this.connect();
    if (this.opts.pingIntervalMs > 0) {
      this.pinger = setInterval(() => {
        if (!this.stopped && this.state === "open" && this.ws?.readyState === WebSocket.OPEN) {
          try {
            this.ws.ping();
          } catch {}
        }
      }, this.opts.pingIntervalMs);
    }
    this.watchdog = setInterval(() => this.checkStall(), this.opts.checkIntervalMs);
  }

  stop() {
    this.stopped = true;
    if (this.pinger) {
      clearInterval(this.pinger);
      this.pinger = null;
    }
    if (this.watchdog) {
      clearInterval(this.watchdog);
      this.watchdog = null;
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
      subs: this.subs.size,
      msgs: this.msgs,
      bytes: this.bytes,
      pongs: this.pongs,
      connects: this.connects,
      reconnects: this.reconnects,
      watchdog_reconnects: this.watchdogReconnects,
      last_stall_at: this.lastStallAt,
      stalls: [...this.stalls],
    };
  }

  size() {
    return this.subs.size;
  }
  has(key: string) {
    return this.subs.has(key);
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
    log(`${this.name} ws stall (${reason}, silent ${silentS}s), terminating`);
    try {
      ws.terminate();
    } catch (e) {
      log(`${this.name} ws terminate error`, (e as Error).message);
    }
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
    log(`${this.name} ws closed`, code, "reconnect in", delay);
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
    this.pending.clear();
    this.bySubId.clear();
    for (const s of this.subs.values()) s.id = undefined;

    const ws = new WebSocket(this.url(), { handshakeTimeout: this.opts.connectTimeoutMs });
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
      log(`${this.name} ws open; resubscribing`, this.subs.size);
      for (const s of this.subs.values()) this.sendSub(s);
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

    ws.on("message", (buf: Buffer) => {
      if (this.ws !== ws) return;
      const rx = Date.now();
      this.lastMsgAt = rx;
      this.msgs++;
      this.bytes += buf.length;
      countHelius(`ws:${this.label}`);
      countHelius(`wsbytes:${this.label}`, buf.length);
      let m: any;
      try {
        m = JSON.parse(buf.toString());
      } catch {
        return;
      }
      if (m.id != null && this.pending.has(m.id)) {
        const p = this.pending.get(m.id)!;
        this.pending.delete(m.id);
        const s = this.subs.get(p.key);
        if (m.error) {
          log(`${this.name} sub error`, p.key, m.error.message);
          return;
        }
        if (typeof m.result === "number") {
          if (!s) {
            // unsubscribed while pending
            this.raw({ jsonrpc: "2.0", id: this.seq++, method: p.unsub, params: [m.result] });
            return;
          }
          s.id = m.result;
          this.bySubId.set(m.result, p.key);
        }
        return;
      }
      const subId = m.params?.subscription;
      if (subId != null) {
        const key = this.bySubId.get(subId);
        const s = key ? this.subs.get(key) : undefined;
        if (s) s.notify(m.params.result, rx);
      }
    });

    ws.on("close", (code) => finalizeClose(code));
    ws.on("error", (e) => {
      log(`${this.name} ws error`, e.message);
      if (this.ws === ws && ws.readyState === WebSocket.CLOSED) {
        finalizeClose(1006);
      }
    });
  }

  private raw(o: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o));
  }
  private sendSub(s: Sub) {
    const id = this.seq++;
    this.pending.set(id, { key: s.key, unsub: s.unsub });
    this.raw({ jsonrpc: "2.0", id, method: s.method, params: s.params });
  }

  subscribe(key: string, method: string, params: unknown[], unsub: string, notify: Notify) {
    if (this.subs.has(key)) return;
    const s: Sub = { key, method, params, unsub, notify };
    this.subs.set(key, s);
    if (this.state === "open") this.sendSub(s);
  }
  unsubscribe(key: string) {
    const s = this.subs.get(key);
    if (!s) return;
    this.subs.delete(key);
    if (s.id != null) {
      this.bySubId.delete(s.id);
      this.raw({ jsonrpc: "2.0", id: this.seq++, method: s.unsub, params: [s.id] });
    }
  }
  keys() {
    return [...this.subs.keys()];
  }
}

export const heliusStd = new HeliusSocket("helius", HELIUS_WS, "std", { stallMs: 90_000, pingIntervalMs: 25_000 });
export const heliusAtlas = new HeliusSocket("helius-atlas", HELIUS_ATLAS_WS, "atlas", { stallMs: 120_000, pingIntervalMs: 25_000 });

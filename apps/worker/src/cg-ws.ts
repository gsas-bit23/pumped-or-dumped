// One CoinGecko WebSocket. G4 always on; G5/G2/G3 pool sets are managed by callers (diffed set_pools/unset_pools).
import WebSocket from "ws";
import { CG_WS, env, log } from "./env.ts";
import { countWs } from "./usage.ts";

type Chan = "OnchainNewToken" | "OnchainPoolStats" | "OnchainTrade" | "OnchainOHLCV";
const CODE: Record<Chan, string> = { OnchainNewToken: "G4", OnchainPoolStats: "G5", OnchainTrade: "G2", OnchainOHLCV: "G3" };
const ident = (c: Chan) => JSON.stringify({ channel: c });

export type CgHandler = (m: any, rxMs: number) => void;

export class CgSocket {
  ws: WebSocket | null = null;
  state: "connecting" | "open" | "closed" = "closed";
  lastMsgAt = 0;
  connects = 0;
  private backoff = 1000;
  private confirmed = new Set<Chan>();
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

  private onData: CgHandler;
  constructor(onData: CgHandler) {
    this.onData = onData;
  }

  start() {
    this.connect();
    this.watchdog = setInterval(() => {
      if (this.state === "open" && Date.now() - this.lastMsgAt > 90_000) {
        log("cg ws silent 90s, reconnecting");
        this.ws?.terminate();
      }
    }, 15_000);
  }
  stop() {
    this.stopped = true;
    if (this.watchdog) clearInterval(this.watchdog);
    this.ws?.close();
  }

  private connect() {
    this.state = "connecting";
    this.confirmed.clear();
    for (const s of Object.values(this.live)) s.clear();
    const ws = new WebSocket(`${CG_WS}?x_cg_pro_api_key=${env.cgKey}`);
    this.ws = ws;
    ws.on("open", () => {
      this.state = "open";
      this.connects++;
      this.lastMsgAt = Date.now();
      this.backoff = 1000;
      log("cg ws open");
      this.send({ command: "subscribe", identifier: ident("OnchainNewToken") });
      for (const c of Object.keys(this.want) as Chan[]) if (this.want[c as keyof typeof this.want].size) this.send({ command: "subscribe", identifier: ident(c) });
    });
    ws.on("message", (buf) => {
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
        const c = JSON.parse(m.identifier).channel as Chan;
        this.confirmed.add(c);
        if (c === "OnchainNewToken") {
          this.send({
            command: "message",
            identifier: ident(c),
            data: JSON.stringify({ network_ids: ["solana"], event_types: ["launchpad_new", "launchpad_graduated"], action: "set_filter" }),
          });
        } else this.sync(c);
        return;
      }
      if (m.code && m.code !== 2000 && m.code !== 3000) log("cg ws ctl", m);
    });
    ws.on("close", (code) => {
      this.state = "closed";
      if (this.stopped) return;
      log("cg ws closed", code, "reconnect in", this.backoff);
      setTimeout(() => this.connect(), this.backoff);
      this.backoff = Math.min(60_000, this.backoff * 2);
    });
    ws.on("error", (e) => log("cg ws error", e.message));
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
      if (this.want[c].size) this.send({ command: "subscribe", identifier: ident(c) });
      return;
    }
    this.sync(c);
  }

  private sync(c: Chan) {
    if (c === "OnchainNewToken") return;
    const want = this.want[c], live = this.live[c];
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

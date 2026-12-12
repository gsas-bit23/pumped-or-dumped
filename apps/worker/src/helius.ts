// Helius mainnet: JSON-RPC (read-only) + standard WebSocket (accountSubscribe / logsSubscribe) + Enhanced WS.
import WebSocket from "ws";
import { HELIUS_RPC, HELIUS_WS, HELIUS_ATLAS_WS, log, sleep } from "./env.ts";
import { countHelius } from "./usage.ts";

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

/** Resubscribing JSON-RPC websocket (works for both standard and atlas endpoints). */
export class HeliusSocket {
  ws: WebSocket | null = null;
  state: "connecting" | "open" | "closed" = "closed";
  lastMsgAt = 0;
  msgs = 0;
  bytes = 0;
  connects = 0;
  private backoff = 1000;
  private seq = 1;
  private subs = new Map<string, Sub>();
  private pending = new Map<number, string>();
  private bySubId = new Map<number, string>();
  private pinger: NodeJS.Timeout | null = null;
  private stopped = false;

  private name: string;
  private url: () => string;
  private label: string;
  constructor(name: string, url: () => string, label: string) {
    this.name = name;
    this.url = url;
    this.label = label;
  }

  start() {
    this.connect();
    this.pinger = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.ping();
    }, 30_000);
  }
  stop() {
    this.stopped = true;
    if (this.pinger) clearInterval(this.pinger);
    this.ws?.close();
  }
  size() {
    return this.subs.size;
  }
  has(key: string) {
    return this.subs.has(key);
  }

  private connect() {
    this.state = "connecting";
    this.pending.clear();
    this.bySubId.clear();
    for (const s of this.subs.values()) s.id = undefined;
    const ws = new WebSocket(this.url());
    this.ws = ws;
    ws.on("open", () => {
      this.state = "open";
      this.connects++;
      this.backoff = 1000;
      log(`${this.name} ws open; resubscribing`, this.subs.size);
      for (const s of this.subs.values()) this.sendSub(s);
    });
    ws.on("message", (buf: Buffer) => {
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
        const key = this.pending.get(m.id)!;
        this.pending.delete(m.id);
        const s = this.subs.get(key);
        if (m.error) {
          log(`${this.name} sub error`, key, m.error.message);
          return;
        }
        if (typeof m.result === "number") {
          if (!s) {
            // unsubscribed while pending
            this.raw({ jsonrpc: "2.0", id: this.seq++, method: "accountUnsubscribe", params: [m.result] });
            return;
          }
          s.id = m.result;
          this.bySubId.set(m.result, key);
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
    ws.on("close", (code) => {
      this.state = "closed";
      if (this.stopped) return;
      log(`${this.name} ws closed`, code, "reconnect in", this.backoff);
      setTimeout(() => this.connect(), this.backoff);
      this.backoff = Math.min(60_000, this.backoff * 2);
    });
    ws.on("error", (e) => log(`${this.name} ws error`, e.message));
  }

  private raw(o: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o));
  }
  private sendSub(s: Sub) {
    const id = this.seq++;
    this.pending.set(id, s.key);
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

export const heliusStd = new HeliusSocket("helius", HELIUS_WS, "std");
export const heliusAtlas = new HeliusSocket("helius-atlas", HELIUS_ATLAS_WS, "atlas");

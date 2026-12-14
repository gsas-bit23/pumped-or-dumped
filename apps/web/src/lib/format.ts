export const isMint = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const short = (s: string, n = 4) => (s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);

export function ago(t: number | string | null | undefined, now = Date.now()): string {
  if (t == null) return "–";
  const ms = now - (typeof t === "string" ? Date.parse(t) : t);
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h${m % 60 ? ` ${m % 60}m` : ""}`;
  return `${Math.floor(h / 24)}d`;
}
export function dur(s: number | null | undefined): string {
  if (s == null || !isFinite(s)) return "–";
  s = Math.round(s);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${String(s % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return `${h}h${String(m % 60).padStart(2, "0")}m`;
}
export function pct(v: number | null | undefined, digits = 0, sign = false): string {
  if (v == null || !isFinite(v)) return "–";
  const s = v.toFixed(digits);
  return `${sign && v > 0 ? "+" : ""}${s}%`;
}
export function ret(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "–";
  const p = v * 100;
  return `${p > 0 ? "+" : ""}${Math.abs(p) >= 100 ? p.toFixed(0) : p.toFixed(1)}%`;
}
export function usd(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "–";
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${Number(v.toPrecision(3))}`;
}
export function price(p: number | null | undefined): string {
  if (p == null || !isFinite(p)) return "–";
  if (p >= 1) return `$${p.toFixed(4)}`;
  const n = Number(p.toPrecision(3));
  return n < 1e-4 ? `$${n.toExponential(2)}` : `$${n}`;
}
/** Same-origin image proxy (/api/img) with IPFS gateway fallback chain, CDN cache, and deterministic avatar fallback. */
export function img(url: string | null | undefined, size = 96, mint?: string, symbol?: string | null): string {
  const qs = new URLSearchParams();
  if (url && url.trim()) qs.set("u", url.trim());
  qs.set("s", String(size));
  if (mint) qs.set("m", mint);
  if (symbol) qs.set("sym", sym(symbol).slice(0, 6));
  return `/api/img?${qs.toString()}`;
}

/** Public ipfs.io / dweb gateways rate-limit hard; pump.fun's own Pinata gateway serves the same CIDs fast. */
export function ipfsGateway(url: string): string {
  const m = url.match(/^ipfs:\/\/(?:ipfs\/)?(.+)$/) || url.match(/^https?:\/\/(?:ipfs\.io|cf-ipfs\.com|cloudflare-ipfs\.com|dweb\.link|gateway\.pinata\.cloud)\/ipfs\/(.+)$/i);
  return m ? `https://pump.mypinata.cloud/ipfs/${m[1]}` : url;
}
export const sym = (s: string | null | undefined) => (s ? s.trim().replace(/^[$＄]+/, "") || "???" : "???");

/**
 * "Raised so far" in plain words. Uses the curve's own quote asset (most curves are SOL; some are WETH/WBTC).
 * A genuine zero (e.g. Mayhem launches where the bot allocation moved the bar) reads "none yet" instead of "0.00".
 */
export function raised(q: string | null | undefined, amount: number | null | undefined): { text: string; note: string | null } {
  if (amount == null || !isFinite(amount) || !q) return { text: "–", note: "unknown quote token" };
  const tiny = q === "SOL" ? amount < 0.005 : amount <= 0;
  if (tiny) return { text: "none yet", note: q === "SOL" ? "no SOL in the pot yet" : null };
  const digits = q === "SOL" ? (amount >= 10 ? 1 : 2) : amount >= 1 ? 3 : 4;
  return { text: `${Number(amount.toFixed(digits))} ${q}`, note: q === "SOL" ? null : `this coin is priced in ${q}, not SOL` };
}

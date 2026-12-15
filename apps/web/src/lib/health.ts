/** Provider timing-comparison keys (who was first, lag, latency) that stay out of the public health JSON. */
const PRIVATE_KEY = /(^|_)(helius|coingecko|cg)_first(_|$)|(^|_)first_source(_|$)|(^|_)(lags?|latency|latencies|lead)(_|$)/;

const snake = (k: string) => k.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** Copy of a worker health snapshot without those keys, at any depth. */
export function publicHealth(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(publicHealth);
  if (v === null || typeof v !== "object") return v;
  return Object.fromEntries(
    Object.entries(v).filter(([k]) => !PRIVATE_KEY.test(snake(k))).map(([k, x]) => [k, publicHealth(x)]),
  );
}

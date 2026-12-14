// pump.fun bonding-curve math. Layout verified live on mainnet (Dec 13 2026):
// 8-byte discriminator, then u64 LE virtualTokenReserves@8, virtualSolReserves@16, realTokenReserves@24,
// realSolReserves@32, tokenTotalSupply@40, complete(bool)@48, creator(pubkey)@49 (newer curves, len >= 81),
// is_mayhem_mode(bool)@81 (pump.fun Mayhem mode: 2B mint supply, 1B allocated to the Mayhem agent at creation),
// quote mint(pubkey)@83 on current 206-byte curves (all zeros = SOL). Verified live Dec 14 2026: curves quoted in
// Wormhole WETH / WBTC (8 decimals) keep "realSolReserves" in quote-token base units and hold only rent lamports.
export const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const PUMP_MIGRATION_AUTHORITY = "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg";
export const DBC_PROGRAM = "dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN";
/** Real token reserves a fresh curve starts with (793.1M tokens, 6 decimals). */
export const INITIAL_REAL_TOKEN = 793_100_000_000_000n;
/** virtualTokenReserves - realTokenReserves is constant on every pump.fun curve. */
export const VIRTUAL_TOKEN_OFFSET = 279_900_000_000_000n;
export const TOKEN_DECIMALS = 6;
export const TOTAL_SUPPLY_UI = 1_000_000_000;

export interface PumpCurve {
  virtualTokenReserves: bigint;
  virtualSolReserves: bigint;
  realTokenReserves: bigint;
  realSolReserves: bigint;
  tokenTotalSupply: bigint;
  complete: boolean;
  creator: string | null;
  mayhem: boolean;
  /** null = SOL; otherwise the SPL mint the curve is priced in. */
  quoteMint: string | null;
}

/** Quote assets seen on pump.fun curves (symbol + decimals). Unknown quote mints show no raised amount. */
export const KNOWN_QUOTES: Record<string, { symbol: string; decimals: number }> = {
  So11111111111111111111111111111111111111112: { symbol: "SOL", decimals: 9 },
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": { symbol: "WETH", decimals: 8 },
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": { symbol: "WBTC", decimals: 8 },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: "USDC", decimals: 6 },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: "USDT", decimals: 6 },
  USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB: { symbol: "USD1", decimals: 6 },
};

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  return "1".repeat(zeros) + out;
}

function u64(b: Uint8Array, o: number): bigint {
  let v = 0n;
  for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(b[o + i]);
  return v;
}

export function parsePumpCurve(data: Uint8Array): PumpCurve | null {
  if (data.length < 49) return null;
  return {
    virtualTokenReserves: u64(data, 8),
    virtualSolReserves: u64(data, 16),
    realTokenReserves: u64(data, 24),
    realSolReserves: u64(data, 32),
    tokenTotalSupply: u64(data, 40),
    complete: data[48] === 1,
    creator: data.length >= 81 ? base58(data.subarray(49, 81)) : null,
    mayhem: data.length >= 82 ? data[81] === 1 : false,
    quoteMint: data.length >= 115 && data.subarray(83, 115).some((b) => b !== 0) ? base58(data.subarray(83, 115)) : null,
  };
}

/** True curve fill in percent (0..100): share of the 793.1M sellable tokens already bought. */
export function progressPct(c: Pick<PumpCurve, "realTokenReserves" | "complete">): number {
  if (c.complete) return 100;
  const left = Number(c.realTokenReserves) / Number(INITIAL_REAL_TOKEN);
  return Math.min(100, Math.max(0, (1 - left) * 100));
}

/** Spot price in SOL per whole token from virtual reserves. */
export function priceSol(c: Pick<PumpCurve, "virtualSolReserves" | "virtualTokenReserves">): number {
  if (c.virtualTokenReserves === 0n) return 0;
  return Number(c.virtualSolReserves) / 1e9 / (Number(c.virtualTokenReserves) / 10 ** TOKEN_DECIMALS);
}

/** Real SOL in the curve, or null when the curve is quoted in another token. */
export function solRaised(c: Pick<PumpCurve, "realSolReserves"> & Partial<Pick<PumpCurve, "quoteMint">>): number | null {
  if (c.quoteMint && c.quoteMint !== "So11111111111111111111111111111111111111112") return null;
  return Number(c.realSolReserves) / 1e9;
}

/** Amount raised in the curve's own quote asset (memecoin-quoted curves exist too: pass a lookup with mint decimals); null if unknown. */
export function quoteRaised(
  c: Pick<PumpCurve, "realSolReserves" | "quoteMint">,
  lookup?: (mint: string) => { symbol: string; decimals: number } | null | undefined,
): { symbol: string; amount: number } | null {
  const q = c.quoteMint ? KNOWN_QUOTES[c.quoteMint] ?? lookup?.(c.quoteMint) : KNOWN_QUOTES.So11111111111111111111111111111111111111112;
  if (!q) return null;
  return { symbol: q.symbol, amount: Number(c.realSolReserves) / 10 ** q.decimals };
}

export interface Sample {
  t: number; // ms
  p: number; // progress %
}

/**
 * Fill velocity in %/min: least-squares slope of progress over the trailing window.
 * Returns null when there is not enough history (< 2 samples or < minSpanMs).
 */
export function velocityPctPerMin(samples: Sample[], now: number, windowMs = 120_000, minSpanMs = 10_000): number | null {
  const s = samples.filter((x) => x.t >= now - windowMs);
  if (s.length < 2) return null;
  const span = s[s.length - 1].t - s[0].t;
  if (span < minSpanMs) return null;
  const n = s.length;
  const mt = s.reduce((a, x) => a + x.t, 0) / n;
  const mp = s.reduce((a, x) => a + x.p, 0) / n;
  let num = 0, den = 0;
  for (const x of s) {
    num += (x.t - mt) * (x.p - mp);
    den += (x.t - mt) ** 2;
  }
  if (den === 0) return 0;
  return (num / den) * 60_000;
}

/** Seconds until 100% at the current velocity, or null if not filling. */
export function etaSeconds(progress: number, velocity: number | null): number | null {
  if (progress >= 100) return 0;
  if (velocity == null || velocity <= 0.01) return null;
  return Math.round(((100 - progress) / velocity) * 60);
}

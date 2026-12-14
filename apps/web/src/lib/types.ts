import { likelyScore, type Score } from "@pod/shared/rules";

/** One lane of the live race frame written by the worker (short keys keep the realtime payload small). */
export interface Lane {
  m: string; // mint
  s: string | null; // symbol
  n: string | null; // name
  img: string | null;
  p: number; // curve progress %
  v: number | null; // %/min
  e: number | null; // eta seconds
  a: number; // created ms
  sol: number | null; // SOL raised (null when the curve is quoted in another token)
  q?: string | null; // quote asset symbol (SOL, WETH, WBTC, ...); null = unknown
  qr?: number | null; // raised in the quote asset
  px: number | null; // price in SOL (null for non-SOL curves)
  g: boolean; // graduated
  ga: number | null;
  dev: number | null;
  snp: number | null;
  sn: number | null;
  top: number | null;
  ma: boolean | null;
  fa: boolean | null;
  mh?: boolean;
  b5: number | null;
  s5: number | null;
  b24: number | null;
  s24: number | null;
  spark: number[];
}
export interface Frame {
  t: number;
  solUsd: number | null;
  lanes: Lane[];
  stats: { launches1h: number; candidates: number; tracked: number; grads?: number; creditsToday?: number; level?: string };
}
export interface GradRow {
  mint: string;
  launchpad: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  pool: string | null;
  curve: string | null;
  created_at: string | null;
  graduated_at: string;
  helius_at: string | null;
  helius_src: string | null;
  cg_at: string | null;
  lag_ms: number | null;
  first_source: string | null;
  ttg_s: number | null;
  dev_buy_pct: number | null;
  sniper_pct: number | null;
  top_holder_pct: number | null;
  buyers_curve: number | null;
  mayhem: boolean | null;
  source: string;
  p0: number | null;
  ret_5m: number | null;
  ret_1h: number | null;
  ret_6h: number | null;
  ret_24h: number | null;
  peak_1h: number | null;
  peak_24h: number | null;
  mdd_1h: number | null;
  mdd_24h: number | null;
  liq0: number | null;
  liq_24h: number | null;
  verdict: "PUMPED" | "DUMPED" | null;
  stage: number;
  note: string | null;
}
export interface TokenRow {
  mint: string;
  launchpad: string;
  curve: string | null;
  name: string | null;
  symbol: string | null;
  image: string | null;
  created_at: string | null;
  creator: string | null;
  dev_buy_pct: number | null;
  sniper_pct: number | null;
  snipers: number | null;
  sniper_wallets?: string[] | null;
  mint_auth: string | null;
  freeze_auth: string | null;
  enriched: boolean;
  progress: number | null;
  sol_raised: number | null;
  quote_symbol?: string | null;
  quote_raised?: number | null;
  price_sol: number | null;
  velocity: number | null;
  eta_s: number | null;
  status: string;
  tracked: boolean;
  graduated_at: string | null;
  buyers_m5: number | null;
  sellers_m5: number | null;
  mayhem: boolean;
  top_holder_pct: number | null;
  buyers_24h: number | null;
  sellers_24h: number | null;
  updated_at: string;
}

export function laneScore(l: Lane): Score {
  return likelyScore({ velocity: l.v, sniperPct: l.snp, devBuyPct: l.dev, topHolderPct: l.top, buyers5m: l.b5, sellers5m: l.s5, mintAuth: l.ma, freezeAuth: l.fa });
}
export function rowToLane(t: TokenRow): Lane {
  return {
    m: t.mint, s: t.symbol, n: t.name, img: t.image, p: t.progress ?? 0, v: t.velocity, e: t.eta_s,
    a: t.created_at ? Date.parse(t.created_at) : Date.now(), sol: t.sol_raised, q: t.quote_symbol ?? null, qr: t.quote_raised ?? null, px: t.price_sol,
    g: t.status === "graduated", ga: t.graduated_at ? Date.parse(t.graduated_at) : null, dev: t.dev_buy_pct, snp: t.sniper_pct,
    sn: t.snipers, top: t.top_holder_pct, ma: t.enriched || t.mint_auth != null ? t.mint_auth != null : null,
    fa: t.enriched || t.freeze_auth != null ? t.freeze_auth != null : null, mh: t.mayhem, b5: t.buyers_m5, s5: t.sellers_m5,
    b24: t.buyers_24h, s24: t.sellers_24h, spark: [],
  };
}

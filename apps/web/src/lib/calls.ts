import "server-only";
import { sel } from "./db";

export interface CallRow {
  pda: string;
  caller: string;
  mint: string;
  kind: number;
  horizon_s: number;
  created_at: string;
  entry_price: number | null;
  progress_bps: number | null;
  status: number;
  resolved_at: string | null;
  exit_price: number | null;
  ret_bps: number | null;
  tx_sig: string | null;
  resolve_sig: string | null;
  symbol: string | null;
}
const COLS = "pda,caller,mint,kind,horizon_s,created_at,entry_price,progress_bps,status,resolved_at,exit_price,ret_bps,tx_sig,resolve_sig,symbol";
export const callsAll = () => sel<CallRow>(`pod_calls?select=${COLS}&order=created_at.desc&limit=1000`);
export const callsBy = (w: string) => sel<CallRow>(`pod_calls?caller=eq.${w}&select=${COLS}&order=created_at.desc&limit=500`);

export function leaderboard(rows: CallRow[]) {
  const m = new Map<string, { caller: string; calls: number; won: number; lost: number; open: number }>();
  for (const r of rows) {
    const e = m.get(r.caller) ?? { caller: r.caller, calls: 0, won: 0, lost: 0, open: 0 };
    e.calls++;
    if (r.status === 1) e.won++;
    else if (r.status === 2) e.lost++;
    else if (r.status === 0) e.open++;
    m.set(r.caller, e);
  }
  return [...m.values()]
    .map((e) => ({ ...e, accuracy: e.won + e.lost ? e.won / (e.won + e.lost) : null }))
    .sort((a, b) => (b.accuracy ?? -1) - (a.accuracy ?? -1) || b.won - a.won || b.calls - a.calls);
}

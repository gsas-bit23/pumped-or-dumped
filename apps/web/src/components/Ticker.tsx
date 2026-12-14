import { ret, sym } from "@/lib/format";
import type { GradRow } from "@/lib/types";

/** Broadcast-style ticker of real, recent 1h verdicts (CoinGecko OHLCV). Pauses on hover; static under reduced motion. */
export default function Ticker({ rows }: { rows: GradRow[] }) {
  if (rows.length < 3) return null;
  const items = rows.map((g) => (
    <span key={g.mint} className="flex shrink-0 items-center gap-2 px-4">
      <span className="display text-sm">${sym(g.symbol).slice(0, 12)}</span>
      <span className={`rounded px-1.5 text-[11px] font-black ${g.verdict === "PUMPED" ? "bg-pump text-ink" : "bg-dumpink text-white"}`}>{g.verdict}</span>
      <span className="num text-sm">{ret(g.ret_1h)}</span>
      <span className="text-white/40" aria-hidden>◆</span>
    </span>
  ));
  return (
    <div className="ticker relative -mx-3 overflow-hidden border-y-[3px] border-ink bg-ink py-2 text-white sm:-mx-5" aria-label="Latest results, 1 hour after graduating">
      <div className="ticker-run flex w-max" style={{ ["--ticker-s" as string]: `${Math.max(30, rows.length * 4)}s` }}>
        <div className="flex">{items}</div>
        <div className="flex" aria-hidden>{items}</div>
      </div>
    </div>
  );
}

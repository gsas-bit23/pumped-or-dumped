/** Photo-finish rubber stamp: PUMPED (green), DUMPED (red), a dashed "1H PENDING" while the hour runs, or "NO DATA" when CoinGecko had no candles to judge. */
export default function Stamp({ v, small = false, noData = false, className = "" }: { v: "PUMPED" | "DUMPED" | null; small?: boolean; noData?: boolean; className?: string }) {
  const size = small ? "px-1.5 py-0.5 text-[11px]" : "px-3 py-1 text-lg sm:text-xl";
  if (!v) return <span className={`stamp stamp-wait ${size} ${className}`}>{noData ? "NO DATA" : small ? "WAIT" : "1H PENDING"}</span>;
  return <span className={`stamp ${v === "PUMPED" ? "stamp-pump" : "stamp-dump"} ${size} ${className}`}>{v}</span>;
}

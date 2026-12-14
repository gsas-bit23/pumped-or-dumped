/** Photo-finish rubber stamp: PUMPED (green), DUMPED (red), or a dashed "1H PENDING" while the hour runs. */
export default function Stamp({ v, small = false, className = "" }: { v: "PUMPED" | "DUMPED" | null; small?: boolean; className?: string }) {
  const size = small ? "px-1.5 py-0.5 text-[11px]" : "px-3 py-1 text-lg sm:text-xl";
  if (!v) return <span className={`stamp stamp-wait ${size} ${className}`}>{small ? "WAIT" : "1H PENDING"}</span>;
  return <span className={`stamp ${v === "PUMPED" ? "stamp-pump" : "stamp-dump"} ${size} ${className}`}>{v}</span>;
}

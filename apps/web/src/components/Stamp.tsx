export default function Stamp({ v, small = false }: { v: "PUMPED" | "DUMPED" | null; small?: boolean }) {
  const cls = small ? "px-1.5 py-0 text-sm" : "px-2.5 py-0.5 text-xl";
  if (!v) return <span className={`stamp display inline-block text-mute/80 ${cls}`} style={{ animation: "none" }}>PENDING</span>;
  return <span className={`stamp display inline-block ${v === "PUMPED" ? "text-lime" : "text-pink"} ${cls}`}>{v}</span>;
}

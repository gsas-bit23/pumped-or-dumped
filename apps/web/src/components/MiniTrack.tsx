"use client";
import Link from "next/link";
import CoinBuddy from "./CoinBuddy";
import { sym } from "@/lib/format";
import { laneScore, type Frame } from "@/lib/types";
import { useRace } from "@/lib/useRace";

/** Hero-size live track: the 4 furthest-along coins among the current race lanes (real frame, same feed as the full race). */
export default function MiniTrack({ initial }: { initial: Frame | null }) {
  const frame = useRace(initial);
  const lanes = [...(frame?.lanes ?? [])].filter((l) => !l.g).sort((a, b) => b.p - a.p).slice(0, 4);
  return (
    <div className="track-surface on-track relative overflow-hidden rounded-[22px] p-3 ring-[3px] ring-ink" style={{ height: 4 * 66 + 44 }}>
      <div className="mb-1 flex justify-between pl-7 text-[10px] font-extrabold uppercase tracking-wider text-white/85">
        <span>Live · front runners</span>
        <span className="text-flag">100% 🎓</span>
      </div>
      <div className="checker absolute bottom-3 right-3 top-9 w-4 rounded-sm" aria-hidden />
      <ol className="relative h-[264px]">
        {lanes.length === 0 && <li className="py-16 text-center text-sm text-white/85">Connecting to the race…</li>}
        {lanes.map((l, i) => {
          const pump = laneScore(l).call === "LIKELY PUMP";
          const p = Math.max(0, Math.min(100, l.p));
          return (
            <li key={l.m} className={`lane-move absolute inset-x-0 top-0 h-[66px] ${i ? "lane-line" : ""}`} style={{ transform: `translate3d(0,${i * 66}px,0)` }}>
              <span className="absolute left-0 top-2 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white/70 text-[10px] font-extrabold" aria-hidden>{i + 1}</span>
              <Link href={`/t/${l.m}`} className="absolute left-7 top-1.5 z-10 flex max-w-[75%] items-center gap-1 min-h-6 rounded-full bg-white px-2 py-0.5 text-ink">
                <span className={`shrink-0 text-[10px] leading-none ${pump ? "text-pumpink" : "text-dumpink"}`} aria-hidden>{pump ? "▲" : "▼"}</span>
                <span className="display truncate text-xs">${sym(l.s).slice(0, 10)}</span>
                <span className="num text-xs">{p.toFixed(0)}%<span className="sr-only"> to graduation</span></span>
              </Link>
              <div className="absolute bottom-1 left-7 right-6 h-[44px]" aria-hidden>
                <div className="absolute inset-x-0 bottom-[2px] h-1 overflow-hidden rounded-full bg-white/10">
                  <div className={`fill-move h-full w-full ${pump ? "bg-pump" : "bg-dump"}`} style={{ transform: `scaleX(${p / 100})` }} />
                </div>
                <div className="runner-move absolute inset-0" style={{ transform: `translate3d(${p}%,0,0)` }}>
                  <span className="absolute bottom-0 block w-[44px]" style={{ left: -32 }}>
                    <CoinBuddy image={l.img} mint={l.m} symbol={l.s} size={44} step={0.3} idle={l.v == null || l.v <= 0.05} className="h-auto w-full" />
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

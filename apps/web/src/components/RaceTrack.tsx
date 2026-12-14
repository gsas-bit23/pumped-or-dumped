"use client";
import { useMemo, useState } from "react";
import CoinBuddy from "./CoinBuddy";
import TokenCard from "./TokenCard";
import CgBadge from "./CgBadge";
import { ago, dur, sym } from "@/lib/format";
import { laneScore, type Frame, type Lane } from "@/lib/types";
import { useRace, useTick } from "@/lib/useRace";

const COLORS = ["#ff3d5e", "#ffd23f", "#5fd0ff", "#13c76f", "#ffffff", "#b69cff"];

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        dx: `${Math.round(Math.cos((i / 22) * Math.PI * 2) * (40 + (i % 5) * 14))}px`,
        dy: `${Math.round(Math.sin((i / 22) * Math.PI * 2) * (30 + (i % 4) * 12) - 20)}px`,
        rot: `${(i * 67) % 360}deg`,
        c: COLORS[i % COLORS.length],
        d: (i % 6) * 0.04,
      })),
    [],
  );
  return (
    <div className="confetti pointer-events-none absolute right-2 top-1/2 h-0 w-0" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} style={{ background: b.c, ["--dx" as string]: b.dx, ["--dy" as string]: b.dy, ["--rot" as string]: b.rot, animationDelay: `${b.d}s` }} />
      ))}
    </div>
  );
}

function LaneRow({ l, i, onOpen }: { l: Lane; i: number; onOpen: () => void }) {
  const pump = laneScore(l).call === "LIKELY PUMP";
  const p = l.g ? 100 : Math.max(0, Math.min(100, l.p));
  const step = l.g ? 0.22 : l.v == null ? 0.5 : Math.max(0.2, Math.min(0.6, 0.6 - l.v * 0.04));
  const idle = !l.g && (l.v == null || l.v <= 0.05);
  const name = `$${sym(l.s).slice(0, 12)}`;
  return (
    <div className="lane-move absolute inset-x-0 top-0" style={{ height: "var(--lane-h)", transform: `translate3d(0, calc(${i} * var(--lane-h)), 0)` }}>
      {i > 0 && <div className="lane-line absolute inset-x-0 top-0" aria-hidden />}
      {/* lane number */}
      <div className="absolute left-0 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/70 text-xs font-extrabold" aria-hidden>
        {i + 1}
      </div>
      {/* name tag = the accessible control */}
      <button
        onClick={onOpen}
        className="absolute left-9 top-1.5 z-10 flex min-h-8 max-w-[70%] items-center gap-1.5 rounded-full bg-white py-1 pl-2 pr-2.5 text-ink shadow-[0_2px_0_rgba(0,0,0,.25)] transition-transform hover:-translate-y-0.5"
        aria-label={`${name}: ${p.toFixed(0)}% to graduation${l.g ? ", graduated" : ""}, quick read leaning ${pump ? "pump" : "dump"}. Open details`}
      >
        <span className={`shrink-0 text-[11px] leading-none ${pump ? "text-pumpink" : "text-dumpink"}`} aria-hidden>{pump ? "▲" : "▼"}</span>
        <span className="display truncate text-[13px] sm:text-sm">{name}</span>
        <span className="num text-sm font-medium">{p.toFixed(0)}%</span>
      </button>
      {/* runway: trail + runner (translateX in % of the runway width) */}
      <div className="absolute bottom-5 left-9 right-7 sm:right-9" style={{ height: "var(--runner)" }}>
        <div className="absolute inset-x-0 bottom-[3px] h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className={`fill-move h-full w-full rounded-full ${pump ? "bg-pump" : "bg-dump"}`} style={{ transform: `scaleX(${p / 100})` }} />
        </div>
        <div className="runner-move absolute inset-0" style={{ transform: `translate3d(${p}%, 0, 0)` }} aria-hidden>
          <button tabIndex={-1} onClick={onOpen} className="absolute bottom-0 cursor-pointer" style={{ left: "calc(var(--runner) * -0.72)", width: "var(--runner)" }}>
            <span className={`block ${l.g ? "diving" : ""}`}>
              <CoinBuddy image={l.img} mint={l.m} symbol={l.s} size={80} step={step} idle={idle} className="h-auto w-full" />
            </span>
          </button>
        </div>
        {l.g && <Confetti />}
      </div>
      <div className="absolute bottom-0.5 left-9 flex gap-3 text-[11px] font-medium text-white/85">
        {l.g ? (
          <span className="rounded-full bg-flag px-2 py-0.5 font-extrabold text-ink">🎓 GRADUATED!</span>
        ) : (
          <>
            {l.e != null && <span>finish in ~<b className="num text-white">{dur(l.e)}</b></span>}
            <span suppressHydrationWarning>born {ago(l.a)} ago</span>
          </>
        )}
      </div>
      {l.g && <div className="flashbulb" aria-hidden />}
    </div>
  );
}

export default function RaceTrack({ initial, lanesMax = 12, heading = "h2" }: { initial: Frame | null; lanesMax?: number; heading?: "h1" | "h2" }) {
  const frame = useRace(initial);
  const [open, setOpen] = useState<string | null>(null);
  useTick(4000);

  const lanes = (frame?.lanes ?? []).slice(0, lanesMax);
  const openLane = (frame?.lanes ?? []).find((l) => l.m === open) ?? null;
  // eslint-disable-next-line react-hooks/purity -- staleness is a wall-clock check, re-evaluated by useTick
  const stale = frame ? Date.now() - frame.t > 30_000 : true;
  const H = heading;

  return (
    <section aria-labelledby="race-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker flex items-center gap-2 text-track">
            <span className={`h-2.5 w-2.5 rounded-full ${stale ? "bg-mute" : "live-dot bg-dump"}`} aria-hidden />
            {stale ? "Reconnecting to the live feed…" : "Live from Solana"}
          </div>
          <H id="race-title" className="display mt-1 text-[26px] sm:text-4xl">Who&apos;s graduating next?</H>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-ink2">
          <span className="chip px-3 py-1.5"><b className="num text-ink">{frame?.stats.launches1h ?? "–"}</b> new coins in the last hour</span>
          <span className="chip px-3 py-1.5"><b className="num text-ink">{frame?.stats.tracked ?? "–"}</b> being watched</span>
        </div>
      </div>
      <div className="track-surface on-track relative overflow-hidden rounded-[24px] px-2 pb-3 pt-2 ring-[3px] ring-ink sm:px-4">
        <div className="mb-1 flex items-center justify-between pl-9 pr-1 text-[11px] font-extrabold uppercase tracking-wider text-white/85">
          <span>Start · 0%</span>
          <span className="text-flag">100% = graduates 🎓</span>
        </div>
        {lanes.length === 0 ? (
          <div className="py-20 text-center text-white/85">{frame ? "No coins moving right now — new ones launch every minute." : "Connecting to the race…"}</div>
        ) : (
          <div className="race-lanes relative" style={{ height: `calc(${lanes.length} * var(--lane-h))` }}>
            <div className="checker absolute bottom-0 right-0 top-0 w-5 rounded-sm opacity-90 sm:w-7" aria-hidden />
            {lanes.map((l, i) => (
              <LaneRow key={l.m} l={l} i={i} onOpen={() => setOpen(l.m)} />
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t-2 border-white/25 pt-2 text-[11px] text-white/85">
          <span>
            Our quick read: <span className="font-bold text-pump">▲</span> more healthy signs · <span className="font-bold text-dump">▼</span> more warning signs
          </span>
          <span className="flex items-center gap-3">
            <span suppressHydrationWarning>updated {frame ? ago(frame.t) : "–"} ago</span>
            <CgBadge onDark />
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs text-mute">
        Track % is each coin&apos;s progress on its pump.fun bonding curve, read straight from the Solana chain (Helius). Tap a coin for its safety check.
      </p>
      {openLane && <TokenCard lane={openLane} onClose={() => setOpen(null)} />}
    </section>
  );
}

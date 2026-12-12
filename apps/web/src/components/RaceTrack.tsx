"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import CoinBuddy from "./CoinBuddy";
import TokenCard from "./TokenCard";
import CgBadge from "./CgBadge";
import { supa } from "@/lib/supa";
import { ago, dur, sym } from "@/lib/format";
import { laneScore, type Frame, type Lane } from "@/lib/types";

const COLORS = ["#ff3d9a", "#ffc83d", "#3dd6ff", "#b8f53a", "#ff7a3d", "#c77dff"];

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
    <div className="confetti pointer-events-none absolute right-6 top-1/2 h-0 w-0">
      {bits.map((b, i) => (
        <i key={i} style={{ background: b.c, ["--dx" as string]: b.dx, ["--dy" as string]: b.dy, ["--rot" as string]: b.rot, animationDelay: `${b.d}s` }} />
      ))}
    </div>
  );
}

function LaneRow({ l, top, h, onOpen, narrow }: { l: Lane; top: number; h: number; onOpen: () => void; narrow: boolean }) {
  const score = laneScore(l);
  const pump = score.call === "LIKELY PUMP";
  const color = pump ? "var(--lime)" : "var(--pink)";
  const p = l.g ? 100 : Math.max(0, Math.min(100, l.p));
  const runner = narrow ? 66 : 92;
  const barH = narrow ? 26 : 32;
  // faster fill => faster legs
  const step = l.g ? 0.22 : l.v == null ? 0.5 : Math.max(0.2, Math.min(0.6, 0.6 - l.v * 0.04));
  const idle = !l.g && (l.v == null || l.v <= 0.05);
  return (
    <div className="lane-move absolute inset-x-0" style={{ top, height: h }}>
      <div className="absolute inset-x-0 bottom-5 flex items-center gap-2">
        <div className="relative flex-1">
          <div className="relative overflow-hidden rounded-full bg-panel2 ring-1 ring-line" style={{ height: barH }}>
            <div className="fill-move absolute inset-y-0 left-0 rounded-full" style={{ width: `${p}%`, background: color, opacity: 0.9 }} />
            <div className="absolute inset-y-0 left-1 flex items-center">
              <span className={`display truncate rounded-full bg-bg/85 px-2.5 py-0.5 ring-1 ring-white/10 ${narrow ? "text-sm" : "text-base"}`} style={{ color }}>
                ${sym(l.s).slice(0, 12)} <span className="num font-bold">{p.toFixed(0)}%</span>
              </span>
            </div>
          </div>
          <button
            onClick={onOpen}
            className="runner-move absolute bottom-[calc(100%-6px)] cursor-pointer"
            style={{ left: `calc(${p}% - ${runner * 0.72}px)` }}
            aria-label={`Open $${l.s ?? ""}`}
          >
            <span className={`block ${l.g ? "diving" : ""}`}>
              <CoinBuddy image={l.img} mint={l.m} symbol={l.s} size={runner} step={step} idle={idle} />
            </span>
          </button>
          {l.g && <Confetti />}
        </div>
        <div className={`checker shrink-0 rounded-md ring-1 ring-white/30 ${narrow ? "h-7 w-5" : "h-9 w-7"}`} />
      </div>
      <div className="absolute bottom-0 left-3 flex gap-3 text-[11px] text-mute">
        {l.g ? (
          <span className="rounded-full bg-lime px-2 py-0.5 font-extrabold text-bg">GRADUATED!</span>
        ) : (
          <>
            {l.e != null && <span>ETA <b className="num text-fg">{dur(l.e)}</b></span>}
            {l.v != null && <span className="num">{l.v.toFixed(1)}%/min</span>}
            <span suppressHydrationWarning>age {ago(l.a)}</span>
          </>
        )}
      </div>
    </div>
  );
}

export default function RaceTrack({ initial }: { initial: Frame | null }) {
  const [frame, setFrame] = useState<Frame | null>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [, tick] = useState(0);
  const lastRx = useRef(Date.now());

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener("change", f);
    const ch = supa()
      .channel("race")
      .on("postgres_changes", { event: "*", schema: "public", table: "pod_radar", filter: "id=eq.race" }, (msg) => {
        const fr = (msg.new as { frame?: Frame })?.frame;
        if (fr) {
          lastRx.current = Date.now();
          setFrame(fr);
        }
      })
      .subscribe();
    // fallback poll when realtime is quiet (e.g. blocked websockets)
    const poll = setInterval(async () => {
      tick((x) => x + 1);
      if (Date.now() - lastRx.current < 8000) return;
      const { data } = await supa().from("pod_radar").select("frame").eq("id", "race").maybeSingle();
      if (data?.frame) {
        lastRx.current = Date.now();
        setFrame(data.frame as Frame);
      }
    }, 4000);
    return () => {
      mq.removeEventListener("change", f);
      clearInterval(poll);
      supa().removeChannel(ch);
    };
  }, []);

  const lanes = frame?.lanes ?? [];
  const h = narrow ? 100 : 124;
  const openLane = lanes.find((l) => l.m === open) ?? null;
  const stale = frame ? Date.now() - frame.t > 30_000 : true;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-lime">
            <span className={`h-2 w-2 rounded-full ${stale ? "bg-mute" : "live-dot bg-lime"}`} /> LIVE GRADUATION RACE
          </div>
          <h1 className="display text-[28px] leading-tight sm:text-5xl">Who&apos;s graduating next?</h1>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-mute">
          <span className="chip px-3 py-1"><b className="num text-fg">{frame?.stats.launches1h ?? "–"}</b> launches/1h</span>
          <span className="chip px-3 py-1"><b className="num text-fg">{frame?.stats.tracked ?? "–"}</b> curves live</span>
        </div>
      </div>
      <div className="card relative overflow-hidden px-3 pb-3 pt-2 sm:px-5">
        <div className="mb-1 flex justify-between text-[11px] font-bold text-mute">
          <span>0% START</span>
          <span className="text-lime">100% GRADUATED 🏁</span>
        </div>
        {lanes.length === 0 ? (
          <div className="py-20 text-center text-mute">{frame ? "No curves moving right now" : "Connecting…"}</div>
        ) : (
          <div className="relative" style={{ height: lanes.length * h }}>
            {lanes.map((l, i) => (
              <LaneRow key={l.m} l={l} top={i * h} h={h} narrow={narrow} onOpen={() => setOpen(l.m)} />
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[11px] text-mute">
          <CgBadge />
          <span>curve % from Solana (Helius) · <span className="text-lime">lime</span> = likely pump · <span className="text-pink">pink</span> = likely dump</span>
          <span suppressHydrationWarning>updated {frame ? ago(frame.t) : "–"} ago</span>
        </div>
      </div>
      {openLane && <TokenCard lane={openLane} onClose={() => setOpen(null)} />}
    </section>
  );
}

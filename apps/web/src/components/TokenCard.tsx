"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { badgeAuth, badgeDev, badgeHolder, badgeSniper, type Badge } from "@pod/shared/rules";
import { TokenLogo } from "./CoinBuddy";
import CgBadge from "./CgBadge";
import CallButton from "./CallButton";
import { ago, dur, pct, sym } from "@/lib/format";
import { laneScore, type Lane } from "@/lib/types";

const tone: Record<Badge, string> = {
  good: "bg-lime/12 text-lime ring-lime/30",
  warn: "bg-warn/12 text-warn ring-warn/30",
  bad: "bg-pink/12 text-pink ring-pink/30",
  none: "bg-panel2 text-mute ring-line",
};
const icon: Record<Badge, string> = { good: "✓", warn: "!", bad: "✕", none: "·" };

export function Pill({ b, label }: { b: Badge; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold ring-1 ${tone[b]}`}>
      <span className="num">{icon[b]}</span>
      {label}
    </span>
  );
}

export function SafetyBadges({ l }: { l: Lane }) {
  const speed: Badge = l.v == null ? "none" : l.v >= 2 ? "good" : l.v >= 0.5 ? "warn" : "bad";
  return (
    <div className="flex flex-wrap gap-1.5">
      <Pill b={badgeAuth(l.ma)} label={l.ma == null ? "Mint ?" : l.ma ? "Mint open" : "Mint locked"} />
      <Pill b={badgeAuth(l.fa)} label={l.fa == null ? "Freeze ?" : l.fa ? "Freeze on" : "No freeze"} />
      <Pill b={badgeDev(l.dev)} label={`Dev ${pct(l.dev, 1)}`} />
      <Pill b={badgeSniper(l.snp)} label={`Snipers ${pct(l.snp, 1)}`} />
      <Pill b={badgeHolder(l.top)} label={`Top holder ${pct(l.top, 1)}`} />
      <Pill b={speed} label={l.v == null ? "Speed ?" : `${l.v.toFixed(1)}%/min`} />
      {l.mh && <Pill b="warn" label="Mayhem mode" />}
    </div>
  );
}

export function ScoreBox({ l }: { l: Lane }) {
  const s = laneScore(l);
  const [open, setOpen] = useState(false);
  const pump = s.call === "LIKELY PUMP";
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <div className={`rounded-2xl px-3 py-3 text-center ${pump ? "bg-lime text-bg shadow-[0_0_30px_rgba(184,245,58,.35)]" : "bg-panel2 text-mute"}`}>
          <div className="display text-xl sm:text-2xl">↗ Likely PUMP</div>
        </div>
        <div className={`rounded-2xl px-3 py-3 text-center ${!pump ? "bg-pink text-white shadow-[0_0_30px_rgba(255,61,154,.35)]" : "bg-panel2 text-mute"}`}>
          <div className="display text-xl sm:text-2xl">↘ Likely DUMP</div>
        </div>
      </div>
      <button onClick={() => setOpen(!open)} className="mt-2 w-full text-center text-xs text-mute hover:text-fg">
        score <span className="num font-bold text-fg">{s.score}</span>/100 · {s.inputs} signals · {open ? "hide" : "why?"}
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 rounded-xl bg-bg/60 p-2 text-xs">
          <li className="flex justify-between text-mute"><span>start</span><span className="num">50</span></li>
          {s.parts.map((p) => (
            <li key={p.key} className="flex justify-between">
              <span>{p.label} <span className="text-mute">({p.value})</span></span>
              <span className={`num ${p.points > 0 ? "text-lime" : p.points < 0 ? "text-pink" : "text-mute"}`}>{p.points > 0 ? "+" : ""}{p.points}</span>
            </li>
          ))}
          <li className="pt-1 text-mute">
            <Link href="/docs#score" className="underline">formula</Link> · not advice
          </li>
        </ul>
      )}
    </div>
  );
}

export default function TokenCard({ lane, onClose }: { lane: Lane; onClose: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((x) => x + 1), 1000);
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => {
      clearInterval(h);
      window.removeEventListener("keydown", k);
    };
  }, [onClose]);
  const l = lane;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="absolute inset-x-6 -top-3 h-full rotate-2 rounded-[26px] bg-pink/25" />
        <div className="absolute inset-x-3 -top-1.5 h-full -rotate-1 rounded-[26px] bg-lime/20" />
        <div className="card relative space-y-4 p-5">
          <button onClick={onClose} className="absolute right-4 top-3 text-xl text-mute hover:text-fg" aria-label="close">×</button>
          <div className="flex items-center gap-4">
            <TokenLogo image={l.img} mint={l.m} symbol={l.s} size={76} />
            <div className="min-w-0 flex-1">
              <div className="display truncate text-4xl">${sym(l.s)}</div>
              <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-bg">
                <div className="fill-move h-full rounded-full bg-gradient-to-r from-lime/60 to-lime" style={{ width: `${l.p}%` }} />
              </div>
              <div className="mt-1 text-sm text-mute">
                Curve <span className="num font-bold text-fg">{l.p.toFixed(1)}%</span> to graduation
                {l.e != null && !l.g && <> · ETA <span className="num text-fg">{dur(l.e)}</span></>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 border-y border-line py-3 text-center">
            <div>
              <div className="text-[11px] text-mute">Age</div>
              <div className="num text-lg font-bold">{ago(l.a)}</div>
            </div>
            <div>
              <div className="text-[11px] text-mute">Buyers 24h</div>
              <div className="num text-lg font-bold">{l.b24 ?? "–"}</div>
            </div>
            <div>
              <div className="text-[11px] text-mute">SOL raised</div>
              <div className="num text-lg font-bold">{l.sol.toFixed(1)}</div>
            </div>
          </div>
          <SafetyBadges l={l} />
          <ScoreBox l={l} />
          <div className="flex gap-2">
            <Link href={`/t/${l.m}`} className="flex-1 rounded-2xl bg-panel2 py-2.5 text-center font-bold hover:bg-line">Token page →</Link>
            <CallButton mint={l.m} symbol={l.s} disabled={l.g} className="flex-1" />
          </div>
          <div className="text-center"><CgBadge /></div>
        </div>
      </div>
    </div>
  );
}

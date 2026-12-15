"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { badgeAuth, badgeDev, badgeHolder, badgeSniper, type Badge } from "@pod/shared/rules";
import { TokenLogo } from "./CoinBuddy";
import CgBadge from "./CgBadge";
import { ago, dur, pct, raised, sym } from "@/lib/format";
import { laneScore, type Lane } from "@/lib/types";
import { useTick } from "@/lib/useRace";

const tone: Record<Badge, string> = {
  good: "border-pump/40 bg-pump/10",
  warn: "border-flag/70 bg-flag/15",
  bad: "border-dump/40 bg-dump/10",
  none: "border-line bg-paper",
};
const iconCls: Record<Badge, string> = {
  good: "bg-pump text-ink",
  warn: "bg-flag text-ink",
  bad: "bg-dumpink text-white",
  none: "bg-line text-ink2",
};
const icon: Record<Badge, string> = { good: "✓", warn: "!", bad: "✕", none: "?" };
const word: Record<Badge, string> = { good: "Good sign", warn: "Careful", bad: "Warning", none: "Not checked yet" };

function Check({ b, text }: { b: Badge; text: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2.5 rounded-xl border-[1.5px] px-2.5 py-2 text-sm ${tone[b]}`}>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${iconCls[b]}`} aria-hidden>
        {icon[b]}
      </span>
      <span className="sr-only">{word[b]}: </span>
      <span className="text-ink">{text}</span>
    </li>
  );
}

/** Safety check in plain words (same thresholds as the score; see /docs#safety). */
export function SafetyBadges({ l }: { l: Lane }) {
  const speed: Badge = l.v == null ? "none" : l.v >= 2 ? "good" : l.v >= 0.5 ? "warn" : "bad";
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2" aria-label="Safety check">
      <Check b={badgeAuth(l.ma)} text={l.ma == null ? "Can the creator print more coins? Checking…" : l.ma ? "Creator can still print more coins" : "No one can print more coins"} />
      <Check b={badgeAuth(l.fa)} text={l.fa == null ? "Can wallets be frozen? Checking…" : l.fa ? "Creator can freeze wallets" : "Your coins can't be frozen"} />
      <Check b={badgeDev(l.dev)} text={l.dev == null ? "Creator's own buy: not known yet" : <>Creator bought <b className="num">{pct(l.dev, 1)}</b> at launch</>} />
      <Check b={badgeSniper(l.snp)} text={l.snp == null ? "Launch bots: not known yet" : <>Bots grabbed <b className="num">{pct(l.snp, 1)}</b> in the first second</>} />
      <Check b={badgeHolder(l.top)} text={l.top == null ? "Biggest wallet: not known yet" : <>Biggest wallet holds <b className="num">{pct(l.top, 1)}</b></>} />
      <Check b={speed} text={l.v == null ? "Race speed: measuring…" : l.v < -0.05 ? <>Going <b>backwards</b>: more selling than buying</> : l.v < 0.05 ? <><b>Stalled</b>: barely moving right now</> : <>Racing at <b className="num">{l.v.toFixed(1)}%</b> a minute</>} />
      {l.mh && <Check b="warn" text="Mayhem mode: a pump.fun bot trades this coin" />}
    </ul>
  );
}

/** The guide (/docs) explains the quick read in words; the points table lives in the repo docs. */
const FORMULA_URL = "https://github.com/gsas-bit23/pumped-or-dumped/blob/main/docs/TECHNICAL.md#quick-read-points";

const PLAIN: Record<string, string> = {
  speed: "Race speed",
  flow: "Buyers vs sellers (5 min)",
  snipers: "Bots at launch",
  dev: "Creator's own buy",
  holder: "Biggest wallet",
  mint: "Can print more coins",
  freeze: "Can freeze wallets",
};

export function ScoreBox({ l }: { l: Lane }) {
  const s = laneScore(l);
  const [open, setOpen] = useState(false);
  const pump = s.call === "LIKELY PUMP";
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="kicker text-ink2">Our quick read</span>
        <Link href="/study#quick-read" className="tap text-xs font-semibold text-track underline underline-offset-2">how has it done?</Link>
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={`Quick read: leaning ${pump ? "PUMP" : "DUMP"}`}>
        <div className={`rounded-2xl border-[2px] px-2 py-2.5 text-center ${pump ? "border-ink bg-pump text-ink shadow-[0_3px_0_var(--ink)]" : "border-line text-mute"}`}>
          <div className="display text-base sm:text-lg">↗ Leaning PUMP</div>
        </div>
        <div className={`rounded-2xl border-[2px] px-2 py-2.5 text-center ${!pump ? "border-ink bg-dumpink text-white shadow-[0_3px_0_var(--ink)]" : "border-line text-mute"}`}>
          <div className="display text-base sm:text-lg">↘ Leaning DUMP</div>
        </div>
      </div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="mt-1 min-h-9 w-full text-center text-xs text-ink2 hover:text-ink">
        score <span className="num font-medium text-ink">{s.score}</span>/100 from {s.inputs} signals · <span className="underline underline-offset-2">{open ? "hide" : "why?"}</span>
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 rounded-xl bg-paper p-2.5 text-xs">
          <li className="flex justify-between text-mute"><span>everyone starts at</span><span className="num">50</span></li>
          {s.parts.map((p) => (
            <li key={p.key} className="flex justify-between gap-2">
              <span>{PLAIN[p.key] ?? p.label} <span className="text-mute">({p.value})</span></span>
              <span className={`num font-medium ${p.points > 0 ? "text-pumpink" : p.points < 0 ? "text-dumpink" : "text-mute"}`}>{p.points > 0 ? "+" : ""}{p.points}</span>
            </li>
          ))}
          <li className="pt-1 text-mute">
            A simple points check, not a prediction and not advice. <a href={FORMULA_URL} target="_blank" rel="noreferrer" className="underline">Full formula</a>
          </li>
        </ul>
      )}
    </div>
  );
}

export default function TokenCard({ lane, onClose }: { lane: Lane; onClose: () => void }) {
  useTick(1000);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const ov = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = ov;
      prev?.focus?.();
    };
  }, [onClose]);
  const l = lane;
  const r = raised(l.q ?? (l.sol != null ? "SOL" : null), l.qr ?? l.sol);
  const p = l.g ? 100 : Math.max(0, Math.min(100, l.p));
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tc-title"
        className="card relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-b-none p-4 sm:rounded-b-[20px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeBtn} onClick={onClose} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-ink2 hover:bg-paper2" aria-label="Close">
          ×
        </button>
        <div className="flex items-center gap-3 pr-10">
          <TokenLogo image={l.img} mint={l.m} symbol={l.s} size={64} />
          <div className="min-w-0 flex-1">
            <h2 id="tc-title" className="display truncate text-2xl sm:text-3xl">${sym(l.s)}</h2>
            {l.n && <div className="truncate text-sm text-mute">{l.n}</div>}
          </div>
        </div>
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">Race to graduation</span>
            <span className="num font-medium">{p.toFixed(1)}%</span>
          </div>
          <div className="mt-1 h-3.5 overflow-hidden rounded-full bg-paper2 ring-1 ring-line">
            <div className="fill-move h-full w-full rounded-full bg-track" style={{ transform: `scaleX(${p / 100})` }} />
          </div>
          <div className="mt-1 text-xs text-mute">
            {l.g ? "Graduated — it now trades on a normal market (PumpSwap)." : l.e != null ? <>At this speed it finishes in about <b className="num text-ink">{dur(l.e)}</b>.</> : "Not moving fast enough to estimate a finish time."}
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-paper p-2">
            <dt className="text-[11px] text-mute">Born</dt>
            <dd suppressHydrationWarning className="num text-base font-medium">{ago(l.a)} ago</dd>
          </div>
          <div className="rounded-xl bg-paper p-2">
            <dt className="text-[11px] text-mute">Buyers 24h</dt>
            <dd className="num text-base font-medium">{l.b24 ?? "–"}</dd>
          </div>
          <div className="rounded-xl bg-paper p-2" title={r.note ?? undefined}>
            <dt className="text-[11px] text-mute">Raised so far</dt>
            <dd className="num truncate text-base font-medium">{r.text}</dd>
          </div>
        </dl>
        {r.note && r.text !== "–" && <p className="mt-1 text-center text-[11px] text-mute">{r.note}</p>}
        <div className="mt-4">
          <div className="kicker mb-1.5 text-ink2">Safety check</div>
          <SafetyBadges l={l} />
        </div>
        <div className="mt-4">
          <ScoreBox l={l} />
        </div>
        <div className="mt-4 flex gap-2">
          <Link href={`/t/${l.m}`} className="btn btn-ink flex-1">Coin page →</Link>
          {!l.g && <Link href={`/t/${l.m}#call`} className="btn btn-flag flex-1">Call it 📣</Link>}
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-mute">
          <span>Chain data via Helius · buyers via CoinGecko</span>
          <CgBadge />
        </div>
      </div>
    </div>
  );
}

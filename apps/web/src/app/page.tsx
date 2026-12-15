import Link from "next/link";
import RaceTrack from "@/components/RaceTrack";
import GradColumn from "@/components/GradColumn";
import MiniTrack from "@/components/MiniTrack";
import PhotoFinish from "@/components/PhotoFinish";
import PasteBox from "@/components/PasteBox";
import Ticker from "@/components/Ticker";
import LandingMotion from "@/components/LandingMotion";
import CoinBuddy, { TokenLogo } from "@/components/CoinBuddy";
import CgBadge from "@/components/CgBadge";
import { GRAD_CARD_COLS } from "@/lib/cols";
import { sel } from "@/lib/db";
import { studySummary } from "@/lib/study";
import { ret, sym } from "@/lib/format";
import type { Frame, GradRow } from "@/lib/types";

export const dynamic = "force-dynamic";

function Rise({ children, d, className = "" }: { children: React.ReactNode; d: number; className?: string }) {
  return (
    <span className="block overflow-hidden pb-[0.08em]">
      <span className={`rise block ${className}`} style={{ animationDelay: `${d}ms` }}>{children}</span>
    </span>
  );
}

export default async function Home() {
  const [fr, grads, judged, study, calls] = await Promise.all([
    sel<{ frame: Frame }>("pod_radar?id=eq.race&select=frame").catch(() => []),
    sel<GradRow>(`pod_graduations?launchpad=eq.pumpfun&source=eq.live&order=graduated_at.desc&limit=3&select=${GRAD_CARD_COLS}`).catch(() => []),
    sel<GradRow>(`pod_graduations?launchpad=eq.pumpfun&verdict=not.is.null&image=not.is.null&order=graduated_at.desc&limit=12&select=${GRAD_CARD_COLS}`).catch(() => []),
    studySummary().catch(() => null),
    sel<{ pda: string }>("pod_calls?select=pda&limit=5000").catch(() => []),
  ]);
  const frame = fr[0]?.frame ?? null;
  // eslint-disable-next-line react-hooks/purity -- server render: is the race feed fresh right now?
  const live = frame != null && Date.now() - frame.t < 60_000;
  const example = frame?.lanes.find((l) => !l.g) ?? null;
  const pumped = study?.pumpedPct ?? null;
  const mostlyDumped = pumped != null && pumped < 50;

  return (
    <div className="space-y-14 sm:space-y-20">
      <LandingMotion />
      {/* ---------- hero ---------- */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.08fr_1fr] lg:gap-12" aria-labelledby="hero-title">
        <div className="min-w-0">
          <div className="kicker flex items-start gap-2 text-track">
            <span className={`mt-[3px] h-2.5 w-2.5 shrink-0 rounded-full ${live ? "live-dot bg-dump" : "bg-mute"}`} aria-hidden />
            <span>{live ? <>Live pump.fun race · {frame.stats.launches1h} new Solana coins in the last hour</> : "Pump.fun race · live feed reconnecting"}</span>
          </div>
          <h1 id="hero-title" className="display mt-3 text-[40px] leading-[0.95] min-[400px]:text-[46px] sm:text-6xl xl:text-7xl">
            <Rise d={0}>Watch the race</Rise>
            <Rise d={90}>before you</Rise>
            <Rise d={180}>
              <span className="inline-block -rotate-1 rounded-lg bg-flag px-2 shadow-[0_5px_0_var(--ink)] ring-[3px] ring-ink">ape in.</span>
            </Rise>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink2">
            New Solana meme coins race to 100% to <b className="text-ink">graduate</b> onto a real market. POD shows the race live, checks each coin for red flags,
            and shows what graduates usually do an hour later.
          </p>
          <div className="mt-6 max-w-xl">
            <PasteBox example={example ? { mint: example.m, symbol: example.s ? sym(example.s) : null } : null} />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a href="#race" className="btn btn-ink">Watch the live race ↓</a>
            <Link href="/docs" className="btn btn-ghost">How it works</Link>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <MiniTrack initial={frame} />
          <PhotoFinish rows={judged.slice(0, 6)} />
        </div>
      </section>

      <Ticker rows={judged} />

      {/* ---------- the live race ---------- */}
      <section id="race" className="scroll-mt-28 sm:scroll-mt-20">
        <div className="grid gap-5 lg:grid-cols-[1fr_330px]">
          <div className="min-w-0">
            <RaceTrack initial={frame} lanesMax={8} />
          </div>
          <div className="min-w-0 lg:pt-[68px]">
            <GradColumn initial={grads} initialVerdicts={judged.slice(0, 5)} />
          </div>
        </div>
      </section>

      {/* ---------- what usually happens (pinned photo wall) ---------- */}
      {study && judged.length > 0 && (
        <section data-wall className="relative overflow-hidden rounded-[28px] bg-ink p-5 text-white ring-[3px] ring-ink sm:p-8" aria-labelledby="wall-title">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <div className="kicker text-flag">What usually happens next</div>
              <h2 id="wall-title" className="display mt-2 text-3xl leading-tight sm:text-5xl">
                {mostlyDumped ? <>Most graduates get <span className="text-dump">dumped</span>.</> : <>Most graduates get <span className="text-pump">pumped</span>.</>}
              </h2>
              <p className="mt-4 text-lg text-white/85">
                Of <b className="num text-white">{study.judged.toLocaleString()}</b> pump.fun coins we followed after graduation{mostlyDumped ? ", only" : ""}
              </p>
              <div className="mt-1 flex flex-wrap items-end gap-x-3">
                <span className="display text-7xl text-pump sm:text-8xl" data-count={pumped?.toFixed(0)} data-suffix="%">{pumped != null ? `${pumped.toFixed(0)}%` : "–"}</span>
                <span className="pb-3 text-lg text-white/85">were higher<br />1 hour later.</span>
              </div>
              <p className="mt-3 text-white/85">
                The typical (median) graduate moved <b className="num text-dump">{ret(study.medRet1h)}</b> in its first hour.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link href="/study" className="btn btn-flag">See all results →</Link>
                <CgBadge onDark />
              </div>
            </div>
            <div className="min-w-0">
              <div className="relative mb-3 h-12" aria-hidden>
                <div className="absolute inset-x-0 bottom-1 h-1 rounded-full bg-white/20" />
                <div data-wall-runner className="absolute bottom-0 left-0 w-[calc(100%-48px)]">
                  <CoinBuddy image={null} mint="POD" symbol="POD" size={48} step={0.3} />
                </div>
              </div>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Latest judged graduates">
                {judged.map((g) => (
                  <li key={g.mint}>
                    <Link href={`/t/${g.mint}`} className="relative flex flex-col items-center gap-1 rounded-2xl bg-white/[0.07] p-2 pb-3 hover:bg-white/15">
                      <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={44} />
                      <span className="display max-w-full truncate text-xs">${sym(g.symbol).slice(0, 9)}</span>
                      <span className="num text-[11px] text-white/80">{ret(g.ret_1h)}</span>
                      <span
                        data-stamp
                        className={`stamp absolute -bottom-1 left-1/2 -ml-[34px] w-[68px] bg-ink px-0.5 text-center text-[10px] ${g.verdict === "PUMPED" ? "text-pump" : "text-dump"}`}
                        style={{ animation: "none" }}
                      >
                        {g.verdict}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ---------- free practice calls ---------- */}
      <section aria-labelledby="calls-title">
        <div className="kicker text-track" data-reveal>Free practice · no real money</div>
        <h2 id="calls-title" className="display mt-2 text-3xl sm:text-5xl" data-reveal>Think you can call it?</h2>
        <ol className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            ["Sign in", "Connect a Solana wallet and sign a message. Free — no transaction."],
            ["Make your call", "Pick a coin that's still racing and call PUMPED or DUMPED."],
            ["Get graded", "POD checks real CoinGecko prices and records the result on Solana devnet."],
          ].map(([t, d], i) => (
            <li key={t} className="card flex gap-3 p-4" data-reveal>
              <span className="display flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-flag text-lg ring-[3px] ring-ink">{i + 1}</span>
              <div>
                <div className="display text-lg">{t}</div>
                <p className="mt-1 text-sm text-ink2">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-wrap items-center gap-3" data-reveal>
          <a href="#race" className="btn btn-flag">Pick a coin ↑</a>
          <Link href="/calls" className="btn btn-ghost">Leaderboard</Link>
          <span className="text-sm text-mute"><b className="num text-ink">{calls.length}</b> practice calls so far · devnet only</span>
        </div>
      </section>
    </div>
  );
}

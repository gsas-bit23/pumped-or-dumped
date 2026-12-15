"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TokenLogo } from "./CoinBuddy";
import Stamp from "./Stamp";
import CgBadge from "./CgBadge";
import { GRAD_CARD_COLS } from "@/lib/cols";
import { supa } from "@/lib/supa";
import { ago, dur, ret, sym } from "@/lib/format";
import { useTick } from "@/lib/useRace";
import type { GradRow } from "@/lib/types";

function GradCard({ g }: { g: GradRow }) {
  // eslint-disable-next-line react-hooks/purity -- countdown to the 1h verdict, refreshed by useTick
  const left = Date.parse(g.graduated_at) + 3600_000 - Date.now();
  return (
    <Link href={`/t/${g.mint}`} className="group flex items-center gap-3 rounded-2xl border-[1.5px] border-line bg-card p-2.5 transition-colors hover:border-ink">
      <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="display truncate text-[15px]">${sym(g.symbol)}</span>
          <span suppressHydrationWarning className="shrink-0 text-[11px] text-mute">{ago(g.graduated_at)} ago</span>
        </div>
        <div suppressHydrationWarning className="text-xs text-ink2">
          {g.verdict ? (
            <>1h later: <b className={`num ${g.verdict === "PUMPED" ? "text-pumpink" : "text-dumpink"}`}>{ret(g.ret_1h)}</b></>
          ) : g.note ? (
            "no price data"
          ) : left > 0 ? (
            <>result in <b suppressHydrationWarning className="num text-ink">{dur(left / 1000)}</b></>
          ) : (
            "result any minute"
          )}
          {g.ttg_s != null && <span className="text-mute"> · raced {dur(g.ttg_s)}</span>}
        </div>
      </div>
      <Stamp v={g.verdict} noData={!!g.note} small />
    </Link>
  );
}

export default function GradColumn({ initial, initialVerdicts = [] }: { initial: GradRow[]; initialVerdicts?: GradRow[] }) {
  const [rows, setRows] = useState<GradRow[]>(initial);
  const [verdicts, setVerdicts] = useState<GradRow[]>(initialVerdicts);
  useTick(5000);
  useEffect(() => {
    const load = async () => {
      const [liveRes, verdRes] = await Promise.all([
        supa().from("pod_graduations").select(GRAD_CARD_COLS).eq("launchpad", "pumpfun").eq("source", "live").order("graduated_at", { ascending: false }).limit(3),
        supa().from("pod_graduations").select(GRAD_CARD_COLS).eq("launchpad", "pumpfun").not("verdict", "is", null).order("graduated_at", { ascending: false }).limit(5),
      ]);
      if (liveRes.data) setRows(liveRes.data as GradRow[]);
      if (verdRes.data) setVerdicts(verdRes.data as GradRow[]);
    };
    const ch = supa()
      .channel("grads")
      // only a "something changed" signal, so ask for the key alone instead of the full row
      .on("postgres_changes", { event: "*", schema: "public", table: "pod_graduations", select: ["mint"] }, () => void load())
      .subscribe();
    const p = setInterval(load, 30_000);
    return () => {
      clearInterval(p);
      supa().removeChannel(ch);
    };
  }, []);
  const liveIds = new Set(rows.map((r) => r.mint));
  const judgedRows = verdicts.filter((v) => !liveIds.has(v.mint));
  return (
    <aside className="card p-3 sm:p-4" aria-labelledby="grad-title">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="grad-title" className="display text-xl">Just graduated</h2>
        <span className="flex items-center gap-1.5 text-xs font-bold text-dumpink"><span className="live-dot h-2 w-2 rounded-full bg-dump" aria-hidden />LIVE</span>
      </div>
      <div className="space-y-2">
        {rows.length === 0 && <div className="py-6 text-center text-sm text-mute">Waiting for the next graduation…</div>}
        {rows.map((g) => <GradCard key={g.mint} g={g} />)}
      </div>
      {judgedRows.length > 0 && (
        <>
          <h3 className="display mb-2 mt-5 text-base">Latest results <span className="font-sans text-xs font-normal normal-case text-mute">(1 hour after graduating)</span></h3>
          <div className="space-y-2">
            {judgedRows.map((g) => <GradCard key={g.mint} g={g} />)}
          </div>
        </>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <Link href="/study" className="tap text-sm font-bold text-track underline underline-offset-2">All results →</Link>
        <CgBadge />
      </div>
    </aside>
  );
}

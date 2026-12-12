"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TokenLogo } from "./CoinBuddy";
import Stamp from "./Stamp";
import { supa } from "@/lib/supa";
import { ago, dur, ret, sym } from "@/lib/format";
import type { GradRow } from "@/lib/types";

const COLS = "mint,launchpad,name,symbol,image,graduated_at,helius_at,cg_at,lag_ms,first_source,ttg_s,ret_1h,verdict,stage,source,note";

function Lag({ g }: { g: Pick<GradRow, "lag_ms" | "helius_at" | "cg_at" | "source"> }) {
  if (g.lag_ms != null)
    return g.lag_ms >= 0 ? (
      <span>⚡ Helius <b className="num text-fg">{(g.lag_ms / 1000).toFixed(1)}s</b> ahead of CoinGecko</span>
    ) : (
      <span>CoinGecko <b className="num text-fg">{(-g.lag_ms / 1000).toFixed(1)}s</b> first</span>
    );
  if (g.helius_at && !g.cg_at) return <span>⚡ Helius saw it · CoinGecko pending</span>;
  if (g.source === "live") return <span>CoinGecko G4</span>;
  return <span>CoinGecko 1h OHLCV</span>;
}

function GradCard({ g }: { g: GradRow }) {
  const left = Date.parse(g.graduated_at) + 3600_000 - Date.now();
  return (
    <Link href={`/t/${g.mint}`} className="flex items-center gap-3 rounded-2xl border border-line bg-bg/40 p-2.5 hover:border-lime/50">
      <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={46} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="display truncate text-lg">${sym(g.symbol)}</span>
          <span suppressHydrationWarning className="shrink-0 text-[11px] text-mute">{ago(g.graduated_at)} ago</span>
        </div>
        <div className="truncate text-[11px] text-mute"><Lag g={g} /></div>
        <div suppressHydrationWarning className="text-[11px] text-mute">
          {g.ttg_s != null && <>raced in <b className="num text-fg">{dur(g.ttg_s)}</b> · </>}
          {g.verdict ? <>1h <b className={`num ${g.verdict === "PUMPED" ? "text-lime" : "text-pink"}`}>{ret(g.ret_1h)}</b></> : g.note ? "no data" : left > 0 ? <>verdict in {dur(left / 1000)}</> : "verdict soon"}
        </div>
      </div>
      <Stamp v={g.verdict} small />
    </Link>
  );
}

export default function GradColumn({ initial, initialVerdicts = [] }: { initial: GradRow[]; initialVerdicts?: GradRow[] }) {
  const [rows, setRows] = useState<GradRow[]>(initial);
  const [verdicts, setVerdicts] = useState<GradRow[]>(initialVerdicts);
  const [, tick] = useState(0);
  useEffect(() => {
    const load = async () => {
      const [liveRes, verdRes] = await Promise.all([
        supa().from("pod_graduations").select(COLS).eq("launchpad", "pumpfun").eq("source", "live").order("graduated_at", { ascending: false }).limit(3),
        supa().from("pod_graduations").select(COLS).eq("launchpad", "pumpfun").not("verdict", "is", null).order("graduated_at", { ascending: false }).limit(5),
      ]);
      if (liveRes.data) setRows(liveRes.data as GradRow[]);
      if (verdRes.data) setVerdicts(verdRes.data as GradRow[]);
    };
    const ch = supa()
      .channel("grads")
      .on("postgres_changes", { event: "*", schema: "public", table: "pod_graduations" }, () => void load())
      .subscribe();
    const h = setInterval(() => tick((x) => x + 1), 5000);
    const p = setInterval(load, 30_000);
    return () => {
      clearInterval(h);
      clearInterval(p);
      supa().removeChannel(ch);
    };
  }, []);
  const liveIds = new Set(rows.map((r) => r.mint));
  const judgedRows = verdicts.filter((v) => !liveIds.has(v.mint));
  return (
    <aside className="card p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="display text-2xl">Just graduated</h2>
        <span className="flex items-center gap-1.5 text-xs text-lime"><span className="live-dot h-2 w-2 rounded-full bg-lime" />Live</span>
      </div>
      <div className="space-y-2">
        {rows.length === 0 && <div className="py-6 text-center text-sm text-mute">Waiting for the first graduation…</div>}
        {rows.map((g) => <GradCard key={g.mint} g={g} />)}
      </div>
      {judgedRows.length > 0 && (
        <>
          <div className="mb-2 mt-4 flex items-center justify-between">
            <h3 className="display text-lg">Latest 1h verdicts</h3>
            <span className="text-[11px] text-mute">CoinGecko OHLCV</span>
          </div>
          <div className="space-y-2">
            {judgedRows.map((g) => <GradCard key={g.mint} g={g} />)}
          </div>
        </>
      )}
      <Link href="/study" className="mt-3 block rounded-2xl border border-line py-2 text-center text-sm font-bold hover:border-lime/50">All graduations & study →</Link>
    </aside>
  );
}

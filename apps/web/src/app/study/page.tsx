import Link from "next/link";
import { studySummary, type Slice } from "@/lib/study";
import { SurvivalChart, ReturnHistogram, PUMP_MARK, DUMP_MARK } from "@/components/StudyCharts";
import { TokenLogo } from "@/components/CoinBuddy";
import Stamp from "@/components/Stamp";
import CgBadge from "@/components/CgBadge";
import { dur, ret, sym, usd } from "@/lib/format";

export const revalidate = 60;
export const metadata = { title: "Survival study — POD" };

function Tile({ label, value, tone }: { label: string; value: string; tone?: "pump" | "dump" }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-mute">{label}</div>
      <div className={`num mt-1 text-3xl font-bold ${tone === "pump" ? "text-lime" : tone === "dump" ? "text-pink" : ""}`}>{value}</div>
    </div>
  );
}

function SliceTable({ title, rows }: { title: string; rows: Slice[] }) {
  return (
    <div className="card p-4">
      <h3 className="display mb-2 text-lg">{title}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] text-mute">
            <th className="font-normal"></th>
            <th className="font-normal">PUMPED share</th>
            <th className="text-right font-normal">med 1h</th>
            <th className="text-right font-normal">n</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line/60">
              <td className="py-1.5 pr-2 whitespace-nowrap">{r.label}</td>
              <td className="w-1/2 pr-2">
                {r.pumpedPct != null ? (
                  <div className="flex items-center gap-2">
                    <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-panel2">
                      <div style={{ width: `${r.pumpedPct}%`, background: PUMP_MARK }} />
                      <div className="ml-[2px] flex-1" style={{ background: DUMP_MARK }} />
                    </div>
                    <span className="num w-10 text-right text-xs">{r.pumpedPct.toFixed(0)}%</span>
                  </div>
                ) : (
                  <span className="text-xs text-mute">no data</span>
                )}
              </td>
              <td className={`num text-right text-xs ${r.medRet1h == null ? "text-mute" : r.medRet1h > 0 ? "text-lime" : "text-pink"}`}>{ret(r.medRet1h)}</td>
              <td className="num text-right text-xs text-mute">{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Study() {
  const s = await studySummary();
  const pumped = s.pumpedPct;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-bold tracking-widest text-lime">SURVIVAL STUDY · PUMP.FUN GRADUATES</div>
          <h1 className="display text-4xl sm:text-5xl">What happens after graduation?</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-mute">
          <Link href="/docs#rule" className="underline">rule</Link>
          <CgBadge />
        </div>
      </div>

      <div className="card overflow-hidden p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="display text-3xl sm:text-4xl">
            <span className="text-lime">{pumped != null ? `${pumped.toFixed(0)}% PUMPED` : "–"}</span>
            <span className="mx-3 text-mute">/</span>
            <span className="text-pink">{pumped != null ? `${(100 - pumped).toFixed(0)}% DUMPED` : "–"}</span>
          </div>
          <div className="text-sm text-mute">
            1 hour after graduation · <b className="num text-fg">{s.judged}</b> graduates judged
          </div>
        </div>
        {pumped != null && (
          <div className="mt-3 flex h-4 overflow-hidden rounded-full">
            <div style={{ width: `${pumped}%`, background: PUMP_MARK }} />
            <div className="ml-[2px] flex-1" style={{ background: DUMP_MARK }} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Graduates tracked" value={String(s.total)} />
        <Tile label="Median return +1h" value={ret(s.medRet1h)} tone={s.medRet1h != null && s.medRet1h > 0 ? "pump" : "dump"} />
        <Tile label="Median return +24h" value={ret(s.medRet24h)} tone={s.medRet24h != null && s.medRet24h > 0 ? "pump" : "dump"} />
        <Tile label="Median peak in 1h" value={ret(s.medPeak1h)} />
        <Tile label="Median max drawdown 24h" value={ret(s.medMdd24h)} tone="dump" />
        <Tile label="Median time to graduate" value={dur(s.medTtg)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="display text-xl">Still above graduation price</h2>
            <CgBadge />
          </div>
          <SurvivalChart data={s.survival} />
        </div>
        <div className="card p-4">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="display text-xl">Return 1h after graduation</h2>
            <CgBadge />
          </div>
          <ReturnHistogram bins={s.bins} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SliceTable title="By time to graduate" rows={s.slices.ttg} />
        <SliceTable title="By sniper share (slot 0–1)" rows={s.slices.sniper} />
        <SliceTable title="By dev buy" rows={s.slices.dev} />
        <SliceTable title="By curve buyers (24h, CoinGecko)" rows={s.slices.buyers} />
        <SliceTable title="Mayhem mode" rows={s.slices.mayhem} />
        <SliceTable title="Sample" rows={s.slices.source} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="card p-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="display text-xl">Latest judged graduates</h2>
            <span className="text-xs text-mute">
              {s.liveJudged} live judged · {Math.max(0, s.live - s.liveJudged)} live awaiting 1h
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-mute">
                  <th className="font-normal">token</th>
                  <th className="font-normal">raced</th>
                  <th className="text-right font-normal">+5m</th>
                  <th className="text-right font-normal">+1h</th>
                  <th className="text-right font-normal">+24h</th>
                  <th className="text-right font-normal">liq @grad</th>
                  <th className="text-right font-normal">verdict</th>
                </tr>
              </thead>
              <tbody>
                {s.recentJudged.slice(0, 25).map((g) => (
                  <tr key={g.mint} className="border-t border-line/60">
                    <td className="py-1.5">
                      <Link href={`/t/${g.mint}`} className="flex items-center gap-2 hover:text-lime">
                        <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={24} />
                        <span>${sym(g.symbol).slice(0, 14)}</span>
                        {g.source === "live" && <span className="rounded bg-lime/15 px-1 text-[10px] font-bold text-lime">LIVE</span>}
                      </Link>
                    </td>
                    <td className="num text-xs text-mute">{dur(g.ttg_s)}</td>
                    {(["ret_5m", "ret_1h", "ret_24h"] as const).map((k) => (
                      <td key={k} className={`num text-right text-xs ${g[k] == null ? "text-mute" : g[k]! > 0 ? "text-lime" : "text-pink"}`}>{ret(g[k])}</td>
                    ))}
                    <td className="num text-right text-xs text-mute">{usd(g.liq0)}</td>
                    <td className="text-right"><Stamp v={g.verdict} small /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="display text-xl">Who sees it first?</h2>
            <div className="num mt-2 text-4xl font-bold text-lime">{s.latency.heliusFirstPct != null ? `${s.latency.heliusFirstPct.toFixed(0)}%` : "–"}</div>
            <div className="text-xs text-mute">of graduations seen by Helius (chain) before CoinGecko</div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-[11px] text-mute">median lead</div><div className="num font-bold">{s.latency.p50 != null ? `${(s.latency.p50 / 1000).toFixed(1)}s` : "–"}</div></div>
              <div><div className="text-[11px] text-mute">p90 lead</div><div className="num font-bold">{s.latency.p90 != null ? `${(s.latency.p90 / 1000).toFixed(1)}s` : "–"}</div></div>
            </div>
            <div className="mt-1 text-[11px] text-mute">n={s.latency.n} graduations seen by both</div>
          </div>
          <div className="card p-4">
            <h2 className="display text-xl">Does the score work?</h2>
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-[11px] text-mute">scored LIKELY PUMP</div><div className="num text-2xl font-bold text-lime">{s.backtest.pump.pumpedPct != null ? `${s.backtest.pump.pumpedPct.toFixed(0)}%` : "–"}</div><div className="text-[11px] text-mute">PUMPED · n={s.backtest.pump.n}</div></div>
              <div><div className="text-[11px] text-mute">scored LIKELY DUMP</div><div className="num text-2xl font-bold text-pink">{s.backtest.dump.pumpedPct != null ? `${s.backtest.dump.pumpedPct.toFixed(0)}%` : "–"}</div><div className="text-[11px] text-mute">PUMPED · n={s.backtest.dump.n}</div></div>
            </div>
            <div className="mt-1 text-[11px] text-mute">live graduates, score from signals stored at graduation (snipers, dev buy, top holder)</div>
          </div>
          <div className="card p-4 text-xs text-mute">
            <div className="mb-1 font-bold text-fg">Sample</div>
            {s.live} observed live by the worker · {s.backfill} backfilled (PumpSwap pools via CoinGecko megafilter, verified on-chain) ·{" "}
            <Link href="/docs#study" className="underline">method</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

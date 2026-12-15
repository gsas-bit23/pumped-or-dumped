import Link from "next/link";
import { studySummary, type Slice } from "@/lib/study";
import { SurvivalChart, ReturnHistogram, PUMP_MARK, DUMP_MARK } from "@/components/StudyCharts";
import { TokenLogo } from "@/components/CoinBuddy";
import Stamp from "@/components/Stamp";
import CgBadge from "@/components/CgBadge";
import { dur, ret, sym, usd } from "@/lib/format";

export const revalidate = 60;
export const metadata = {
  title: "Results: what pump.fun graduates do next",
  description: "How pump.fun coins end up after graduating: share PUMPED vs DUMPED 1 hour later, typical moves, and what made a difference. Updated every minute. Data by CoinGecko API.",
  alternates: { canonical: "/study" },
};

const day = (t: string) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pump" | "dump" }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium text-ink2">{label}</div>
      <div className={`num mt-1 text-3xl font-medium ${tone === "pump" ? "text-pumpink" : tone === "dump" ? "text-dumpink" : ""}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-mute">{hint}</div>}
    </div>
  );
}

function SliceTable({ title, rows }: { title: string; rows: Slice[] }) {
  return (
    <div className="card p-4">
      <h3 className="display mb-2 text-base">{title}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] text-ink2">
            <th scope="col" className="font-semibold"><span className="sr-only">Group</span></th>
            <th scope="col" className="font-semibold">Share PUMPED</th>
            <th scope="col" className="text-right font-semibold">Typical 1h</th>
            <th scope="col" className="text-right font-semibold">Coins</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="py-1.5 pr-2 whitespace-nowrap">{r.label}</td>
              <td className="w-1/2 pr-2">
                {r.pumpedPct != null ? (
                  <div className="flex items-center gap-2">
                    <div className="flex h-2.5 flex-1 overflow-hidden rounded-full" aria-hidden>
                      <div style={{ width: `${r.pumpedPct}%`, background: PUMP_MARK }} />
                      <div className="ml-[2px] flex-1" style={{ background: DUMP_MARK }} />
                    </div>
                    <span className="num w-10 text-right text-xs">{r.pumpedPct.toFixed(0)}%</span>
                  </div>
                ) : (
                  <span className="text-xs text-mute">no data</span>
                )}
              </td>
              <td className={`num text-right text-xs ${r.medRet1h == null ? "text-mute" : r.medRet1h > 0 ? "text-pumpink" : "text-dumpink"}`}>{ret(r.medRet1h)}</td>
              <td className="num text-right text-xs text-ink2">{r.n}</td>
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
  const bt = s.backtest;
  const btGap = bt.pump.pumpedPct != null && bt.dump.pumpedPct != null ? bt.pump.pumpedPct - bt.dump.pumpedPct : null;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker text-track">Results · after graduation</div>
          <h1 className="display mt-1 text-3xl sm:text-5xl">How graduates end up</h1>
          <p className="mt-2 max-w-2xl text-ink2">
            A pump.fun coin that reaches 100% “graduates” to a normal market. We follow the graduates we see and stamp each one <b className="text-pumpink">PUMPED</b> if
            its price is higher 1 hour later, or <b className="text-dumpink">DUMPED</b> if it isn&apos;t. Updated every minute.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <Link href="/docs#rule" className="tap font-semibold text-track underline underline-offset-2">How we judge</Link>
          <CgBadge />
        </div>
      </header>

      <section className="card overflow-hidden p-5" aria-label="Share pumped versus dumped">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Stamp v="PUMPED" />
            <span className="display num text-3xl text-pumpink sm:text-4xl">{pumped != null ? `${pumped.toFixed(0)}%` : "–"}</span>
            <span className="mx-1 text-2xl text-mute" aria-hidden>/</span>
            <Stamp v="DUMPED" />
            <span className="display num text-3xl text-dumpink sm:text-4xl">{pumped != null ? `${(100 - pumped).toFixed(0)}%` : "–"}</span>
          </div>
          <div className="text-sm text-ink2">
            1 hour after graduating · <b className="num text-ink">{s.judged.toLocaleString()}</b> graduates judged
          </div>
        </div>
        {pumped != null && (
          <div className="mt-4 flex h-5 overflow-hidden rounded-full" aria-hidden>
            <div style={{ width: `${pumped}%`, background: PUMP_MARK }} />
            <div className="ml-[2px] flex-1" style={{ background: DUMP_MARK }} />
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Tile label="Typical move after 1 hour" value={ret(s.medRet1h)} hint="median" tone={s.medRet1h != null && s.medRet1h > 0 ? "pump" : "dump"} />
        <Tile label="Typical move after 1 day" value={ret(s.medRet24h)} hint="median" tone={s.medRet24h != null && s.medRet24h > 0 ? "pump" : "dump"} />
        <Tile label="Typical best moment, first hour" value={ret(s.medPeak1h)} hint="median peak" />
        <Tile label="Typical deepest drop, first day" value={ret(s.medMdd24h)} hint="median lowest point" tone="dump" />
        <Tile label="Typical race time to 100%" value={dur(s.medTtg)} hint={`${s.total.toLocaleString()} graduates tracked`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4" aria-labelledby="surv-h">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 id="surv-h" className="display text-lg">Still above the graduation price</h2>
            <CgBadge />
          </div>
          <p className="mb-2 text-xs text-ink2">Share of graduates trading above their first price, at each check-in.</p>
          <SurvivalChart data={s.survival} />
        </section>
        <section className="card p-4" aria-labelledby="hist-h">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 id="hist-h" className="display text-lg">How far they moved in hour one</h2>
            <CgBadge />
          </div>
          <p className="mb-2 text-xs text-ink2">Each bar = share of judged graduates whose 1-hour move landed in that range.</p>
          <ReturnHistogram bins={s.bins} />
        </section>
      </div>

      <section aria-labelledby="slices-h">
        <h2 id="slices-h" className="display text-xl">Does anything make a difference?</h2>
        <p className="mt-1 text-sm text-ink2">Small groups (few coins) are noisy — check the coin count before reading much into a bar.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SliceTable title="By how fast it raced to 100%" rows={s.slices.ttg} />
          <SliceTable title="By launch-bot share" rows={s.slices.sniper} />
          <SliceTable title="By the creator's own buy" rows={s.slices.dev} />
          <SliceTable title="By buyers before graduating" rows={s.slices.buyers} />
          <SliceTable title="Mayhem mode vs normal" rows={s.slices.mayhem} />
          <SliceTable title="Watched live vs history" rows={s.slices.source} />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <section className="card min-w-0 p-4" aria-labelledby="latest-h">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="latest-h" className="display text-lg">Latest judged graduates</h2>
            <span className="text-xs text-ink2">
              {s.liveJudged} judged live · {s.waiting} waiting for their hour · {s.noData} with no price data
            </span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-ink2">
                <th scope="col" className="font-semibold">Coin</th>
                <th scope="col" className="hidden font-semibold sm:table-cell">Raced</th>
                <th scope="col" className="hidden text-right font-semibold sm:table-cell">+5m</th>
                <th scope="col" className="text-right font-semibold">+1h</th>
                <th scope="col" className="hidden text-right font-semibold md:table-cell">+1 day</th>
                <th scope="col" className="hidden text-right font-semibold md:table-cell">Pool size</th>
                <th scope="col" className="text-right font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {s.recentJudged.slice(0, 25).map((g) => (
                <tr key={g.mint} className="border-t border-line">
                  <td className="py-1.5">
                    <Link href={`/t/${g.mint}`} className="flex min-h-8 items-center gap-2 hover:text-track">
                      <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={24} />
                      <span className="max-w-[7.5rem] truncate font-medium sm:max-w-[12rem]">${sym(g.symbol).slice(0, 14)}</span>
                      {g.source === "live" && <span className="rounded bg-track px-1 text-[10px] font-bold text-white">LIVE</span>}
                    </Link>
                  </td>
                  <td className="num hidden text-xs text-ink2 sm:table-cell">{dur(g.ttg_s)}</td>
                  {(["ret_5m", "ret_1h", "ret_24h"] as const).map((k) => (
                    <td
                      key={k}
                      className={`num text-right text-xs ${k === "ret_5m" ? "hidden sm:table-cell" : k === "ret_24h" ? "hidden md:table-cell" : ""} ${g[k] == null ? "text-mute" : g[k]! > 0 ? "text-pumpink" : "text-dumpink"}`}
                    >
                      {ret(g[k])}
                    </td>
                  ))}
                  <td className="num hidden text-right text-xs text-ink2 md:table-cell">{usd(g.liq0)}</td>
                  <td className="py-1 text-right"><Stamp v={g.verdict} small /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="space-y-4">
          <section id="quick-read" className="card scroll-mt-24 p-4" aria-labelledby="qr-h">
            <h2 id="qr-h" className="display text-lg">Is our quick read any good?</h2>
            <p className="mt-1 text-xs text-ink2">Share that ended up PUMPED, by what the quick read said (using only the three signals we store at graduation: launch bots, creator&apos;s buy and biggest wallet).</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-paper p-2.5">
                <div className="text-[11px] text-ink2">said ▲ leaning PUMP</div>
                <div className="num text-2xl font-medium text-pumpink">{bt.pump.pumpedPct != null ? `${bt.pump.pumpedPct.toFixed(0)}%` : "–"}</div>
                <div className="text-[11px] text-mute">were PUMPED · {bt.pump.n} coins</div>
              </div>
              <div className="rounded-xl bg-paper p-2.5">
                <div className="text-[11px] text-ink2">said ▼ leaning DUMP</div>
                <div className="num text-2xl font-medium text-dumpink">{bt.dump.pumpedPct != null ? `${bt.dump.pumpedPct.toFixed(0)}%` : "–"}</div>
                <div className="text-[11px] text-mute">were PUMPED · {bt.dump.n} coins</div>
              </div>
            </div>
            <p className="mt-2 text-xs text-ink2">
              {btGap == null
                ? "Not enough data yet."
                : Math.abs(btGap) < 5
                  ? "Honest answer: barely better than a coin flip so far. Use it as a checklist, not a crystal ball."
                  : btGap > 0
                    ? `Coins it liked were PUMPED ${btGap.toFixed(0)} points more often — helpful, but most coins still dumped.`
                    : "Honest answer: it has not helped on this sample. Treat it as a checklist only."}
            </p>
          </section>
          <section className="card p-4 text-xs text-ink2" aria-label="About the sample">
            <div className="mb-1 font-bold text-ink">About the sample</div>
            {s.live.toLocaleString()} graduations watched live by POD · {s.backfill.toLocaleString()} earlier graduates{s.backfillRange && <> from {day(s.backfillRange[0])} to {day(s.backfillRange[1])}</>} (found with CoinGecko, each checked on Solana) ·{" "}
            <Link href="/docs#study" className="tap font-semibold text-track underline">how it works</Link>
          </section>
        </div>
      </div>
    </div>
  );
}

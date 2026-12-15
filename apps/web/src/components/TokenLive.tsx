"use client";
import { useEffect, useMemo, useState } from "react";
import LiveChart, { type Candle, type Mark } from "./LiveChart";
import { SafetyBadges, ScoreBox } from "./TokenCard";
import CgBadge from "./CgBadge";
import { CANDLE_COLS, TOKEN_COLS, TRADE_COLS } from "@/lib/cols";
import { supa } from "@/lib/supa";
import { ago, dur, price, raised, short, usd } from "@/lib/format";
import { rowToLane, type GradRow, type TokenRow } from "@/lib/types";

interface Trade {
  tx: string;
  t: string;
  side: string;
  amount: number | null;
  usd: number | null;
  price_usd: number | null;
  wallet: string | null;
}

export default function TokenLive({ mint, token: t0, grad }: { mint: string; token: TokenRow | null; grad: GradRow | null }) {
  const [token, setToken] = useState<TokenRow | null>(t0);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [live, setLive] = useState<Candle[]>([]);
  const [pool, setPool] = useState<string | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [chartState, setChartState] = useState<"loading" | "ok" | "empty">("loading");
  const [, tick] = useState(0);

  // heartbeat: ask the worker to stream this token while the page is open
  useEffect(() => {
    let alive = true;
    const beat = () =>
      fetch("/api/watch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint }) })
        .then((r) => r.json())
        .then((d) => alive && d.pool && setPool(d.pool))
        .catch(() => {});
    beat();
    const h = setInterval(beat, 30_000);
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => {
      alive = false;
      clearInterval(h);
      clearInterval(t);
    };
  }, [mint]);

  // history (CoinGecko REST via cache)
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/ohlcv?mint=${mint}`)
        .then((r) => r.json())
        .then((d) => {
          if (!alive) return;
          if (d.pool) setPool(d.pool);
          setCandles(d.candles ?? []);
          setChartState(d.candles?.length ? "ok" : "empty");
        })
        .catch(() => alive && setChartState("empty"));
    load();
    const h = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(h);
    };
  }, [mint]);

  // realtime: token row, live candles (G3), trades (G2)
  useEffect(() => {
    const s = supa();
    const chans = [
      s.channel(`tok-${mint}`).on("postgres_changes", { event: "*", schema: "public", table: "pod_tokens", filter: `mint=eq.${mint}`, select: TOKEN_COLS.split(",") }, (m) => {
        if (m.new && (m.new as TokenRow).mint) setToken(m.new as TokenRow);
      }),
      s.channel(`tr-${mint}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "pod_trades", filter: `mint=eq.${mint}`, select: TRADE_COLS.split(",") }, (m) => {
        const tr = m.new as Trade;
        setTrades((a) => (a.some((x) => x.tx === tr.tx) ? a : [tr, ...a].slice(0, 60)));
      }),
    ];
    chans.forEach((c) => c.subscribe());
    s.from("pod_trades").select(TRADE_COLS).eq("mint", mint).order("t", { ascending: false }).limit(40)
      .then(({ data }) => data && setTrades(data as Trade[]));
    return () => {
      chans.forEach((c) => s.removeChannel(c));
    };
  }, [mint]);

  useEffect(() => {
    if (!pool) return;
    const s = supa();
    const c = s
      .channel(`cd-${pool}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pod_candles", filter: `pool=eq.${pool}`, select: CANDLE_COLS.split(",") }, (m) => {
        const r = m.new as { i: string; t: number; o: number; h: number; l: number; c: number; v: number };
        if (!r || r.i !== "1s") return;
        setLive((a) => {
          const k: Candle = [Number(r.t), r.o, r.h, r.l, r.c, r.v];
          const rest = a.filter((x) => x[0] !== k[0] && x[0] > k[0] - 1800);
          return [...rest, k];
        });
      })
      .subscribe();
    return () => {
      s.removeChannel(c);
    };
  }, [pool]);

  const lane = token ? rowToLane(token) : null;
  const marks = useMemo(() => {
    const out: Mark[] = [];
    const created = token?.created_at ?? grad?.created_at;
    if (created) out.push({ t: Date.parse(created) / 1000, label: "LAUNCH", color: "#2637d4", shape: "circle", above: false });
    const g = grad?.graduated_at ?? token?.graduated_at;
    if (g) out.push({ t: Date.parse(g) / 1000, label: "🎓 GRADUATED", color: "#7a5600", shape: "square", above: true });
    const creator = token?.creator;
    const snipers = new Set(token?.sniper_wallets ?? []);
    for (const tr of trades) {
      if (creator && tr.wallet === creator && tr.side === "sell") out.push({ t: Date.parse(tr.t) / 1000, label: "CREATOR SOLD", color: "#c8133c", shape: "arrowDown", above: true });
      else if (tr.wallet && snipers.has(tr.wallet)) out.push({ t: Date.parse(tr.t) / 1000, label: tr.side === "sell" ? "LAUNCH BOT SOLD" : "LAUNCH BOT BOUGHT", color: "#b07a00", shape: tr.side === "sell" ? "arrowDown" : "arrowUp", above: tr.side === "sell" });
    }
    return out;
  }, [token, grad, trades]);

  const lastPrice = live.length ? live[live.length - 1][4] : candles.length ? candles[candles.length - 1][4] : null;
  const graduated = !!grad || token?.status === "graduated";
  const p = graduated ? 100 : Math.max(0, Math.min(100, token?.progress ?? 0));
  const r = token ? raised(token.quote_symbol ?? null, token.quote_raised ?? null) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-4">
        {!graduated && token && (
          <section className="card p-4" aria-labelledby="race-h">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="race-h" className="display text-lg">Race to graduation</h2>
              <span className="num text-lg font-medium">{p.toFixed(1)}%</span>
            </div>
            <div className="mt-2 h-5 overflow-hidden rounded-full bg-paper2 ring-[1.5px] ring-line">
              <div className="fill-move h-full w-full rounded-full bg-track" style={{ transform: `scaleX(${p / 100})` }} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded-xl bg-paper p-2"><dt className="text-[11px] text-mute">Raised so far</dt><dd className="num truncate font-medium" title={r?.note ?? undefined}>{r?.text ?? "–"}</dd></div>
              <div className="rounded-xl bg-paper p-2"><dt className="text-[11px] text-mute">Speed</dt><dd className="num font-medium">{token.velocity == null ? "–" : token.velocity < -0.05 ? "going back" : token.velocity < 0.05 ? "stalled" : `${token.velocity.toFixed(2)}%/min`}</dd></div>
              <div className="rounded-xl bg-paper p-2"><dt className="text-[11px] text-mute">Finish in</dt><dd className="num font-medium">{token.eta_s != null ? dur(token.eta_s) : "–"}</dd></div>
              <div className="rounded-xl bg-paper p-2"><dt className="text-[11px] text-mute">Last update</dt><dd suppressHydrationWarning className="num font-medium">{ago(token.updated_at)} ago</dd></div>
            </dl>
            {r?.note && r.text !== "–" && <p className="mt-2 text-xs text-mute">Note: {r.note}.</p>}
            <p className="mt-2 text-xs text-mute">At 100% the coin “graduates”: pump.fun moves it to a normal market. Progress is read live from the Solana blockchain.</p>
          </section>
        )}
        <section className="card overflow-hidden p-2 sm:p-3" aria-labelledby="chart-h">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 pb-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h2 id="chart-h" className="display text-lg">Price</h2>
              <b className="num text-lg font-medium">{lastPrice != null ? price(lastPrice) : "\u00a0"}</b>
              <span className="text-xs text-mute">
                1-minute candles (USD){live.length > 0 && <span className="font-bold text-pumpink"> · live</span>}
              </span>
            </div>
            <CgBadge />
          </div>
          {chartState === "empty" && candles.length === 0 && live.length === 0 ? (
            <div className="flex h-[340px] items-center justify-center px-6 text-center text-sm text-mute sm:h-[420px]">No price candles for this coin yet — brand-new coins take a few minutes to show up.</div>
          ) : (
            <LiveChart candles={candles} live={live} marks={marks} />
          )}
        </section>
        <section className="card p-3" aria-labelledby="tape-h">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 id="tape-h" className="display text-lg">Live trades</h2>
            <CgBadge />
          </div>
          {trades.length === 0 ? (
            <div className="py-6 text-center text-sm text-mute">Listening for trades while you watch…</div>
          ) : (
            <div className="max-h-80 overflow-y-auto" data-lenis-prevent tabIndex={0} aria-label="Trade list">
              <table className="num w-full text-xs">
                <thead className="sr-only"><tr><th>When</th><th>Side</th><th>Value</th><th>Price</th><th>Wallet</th></tr></thead>
                <tbody>
                  {trades.map((tr) => (
                    <tr key={tr.tx} className="border-t border-line">
                      <td suppressHydrationWarning className="py-1.5 pl-1 text-mute">{ago(tr.t)}</td>
                      <td><span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${tr.side === "buy" ? "bg-pump/20 text-pumpink" : "bg-dump/15 text-dumpink"}`}>{tr.side.toUpperCase()}</span></td>
                      <td className="text-right">{usd(tr.usd)}</td>
                      <td className="text-right text-mute">{price(tr.price_usd)}</td>
                      <td className="pr-1 text-right">
                        <a className="inline-block py-1 hover:text-track" href={`https://solscan.io/tx/${tr.tx}`} target="_blank" rel="noreferrer">
                          {tr.wallet ? short(tr.wallet) : "tx"}
                          {tr.wallet && tr.wallet === token?.creator && <span className="ml-1 font-bold text-dumpink">CREATOR</span>}
                          {tr.wallet && token?.sniper_wallets?.includes(tr.wallet) && <span className="ml-1 font-bold text-flagink">BOT</span>}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <div className="min-w-0 space-y-4">
        {lane && !graduated && (
          <section className="card space-y-4 p-4" aria-labelledby="safety-h">
            <div>
              <h2 id="safety-h" className="display mb-2 text-lg">Safety check</h2>
              <SafetyBadges l={lane} />
            </div>
            <ScoreBox l={lane} />
          </section>
        )}
        <section className="card p-4 text-sm" aria-labelledby="facts-h">
          <h2 id="facts-h" className="display mb-2 text-lg">Coin facts</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2">
            <dt className="text-ink2">Born</dt><dd suppressHydrationWarning className="num text-right">{token?.created_at ? `${ago(token.created_at)} ago` : grad?.created_at ? `${ago(grad.created_at)} ago` : "–"}</dd>
            <dt className="text-ink2">Buyers / sellers, last 5 min</dt><dd className="num text-right">{token?.buyers_m5 ?? "–"} / {token?.sellers_m5 ?? "–"}</dd>
            <dt className="text-ink2">Buyers / sellers, 24h</dt><dd className="num text-right">{token?.buyers_24h ?? "–"} / {token?.sellers_24h ?? "–"}</dd>
            <dt className="text-ink2">Creator&apos;s own buy</dt><dd className="num text-right">{token?.dev_buy_pct != null ? `${token.dev_buy_pct.toFixed(2)}%` : "–"}</dd>
            <dt className="text-ink2">Launch bots (first second)</dt><dd className="num text-right">{token?.sniper_pct != null ? `${token.sniper_pct.toFixed(2)}% · ${token.snipers} wallets` : "–"}</dd>
            <dt className="text-ink2">Biggest wallet</dt><dd className="num text-right">{token?.top_holder_pct != null ? `${token.top_holder_pct.toFixed(2)}%` : "–"}</dd>
            <dt className="text-ink2">Creator wallet</dt>
            <dd className="num text-right">{token?.creator ? <a className="tap text-track underline underline-offset-2" href={`https://solscan.io/account/${token.creator}`} target="_blank" rel="noreferrer">{short(token.creator)}</a> : "–"}</dd>
            <dt className="text-ink2">Market (pool)</dt>
            <dd className="num text-right">{pool ? <a className="tap text-track underline underline-offset-2" href={`https://www.geckoterminal.com/solana/pools/${pool}`} target="_blank" rel="noreferrer">{short(pool)}</a> : "–"}</dd>
          </dl>
          <p className="mt-3 text-[11px] text-mute">Birth time, buyers/sellers and market via CoinGecko · everything else read from the Solana blockchain.</p>
        </section>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useMemo, useState } from "react";
import LiveChart, { type Candle, type Mark } from "./LiveChart";
import { SafetyBadges, ScoreBox } from "./TokenCard";
import CgBadge from "./CgBadge";
import { supa } from "@/lib/supa";
import { ago, dur, price, short, usd } from "@/lib/format";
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
      s.channel(`tok-${mint}`).on("postgres_changes", { event: "*", schema: "public", table: "pod_tokens", filter: `mint=eq.${mint}` }, (m) => {
        if (m.new && (m.new as TokenRow).mint) setToken(m.new as TokenRow);
      }),
      s.channel(`tr-${mint}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "pod_trades", filter: `mint=eq.${mint}` }, (m) => {
        const tr = m.new as Trade;
        setTrades((a) => (a.some((x) => x.tx === tr.tx) ? a : [tr, ...a].slice(0, 60)));
      }),
    ];
    chans.forEach((c) => c.subscribe());
    s.from("pod_trades").select("tx,t,side,amount,usd,price_usd,wallet").eq("mint", mint).order("t", { ascending: false }).limit(40)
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
      .on("postgres_changes", { event: "*", schema: "public", table: "pod_candles", filter: `pool=eq.${pool}` }, (m) => {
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
    if (created) out.push({ t: Date.parse(created) / 1000, label: "LAUNCH", color: "#3dd6ff", shape: "circle", above: false });
    const g = grad?.graduated_at ?? token?.graduated_at;
    if (g) out.push({ t: Date.parse(g) / 1000, label: "🎓 GRADUATED", color: "#f6c235", shape: "square", above: true });
    const creator = token?.creator;
    const snipers = new Set(token?.sniper_wallets ?? []);
    for (const tr of trades) {
      if (creator && tr.wallet === creator && tr.side === "sell") out.push({ t: Date.parse(tr.t) / 1000, label: "DEV SELL", color: "#ff3d9a", shape: "arrowDown", above: true });
      else if (tr.wallet && snipers.has(tr.wallet)) out.push({ t: Date.parse(tr.t) / 1000, label: tr.side === "sell" ? "SNIPER SELL" : "SNIPER BUY", color: "#ffc83d", shape: tr.side === "sell" ? "arrowDown" : "arrowUp", above: tr.side === "sell" });
    }
    return out;
  }, [token, grad, trades]);

  const lastPrice = live.length ? live[live.length - 1][4] : candles.length ? candles[candles.length - 1][4] : null;
  const graduated = !!grad || token?.status === "graduated";
  const p = graduated ? 100 : token?.progress ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold">Bonding curve</span>
            <span className="num">{graduated ? "🎓 graduated" : `${p.toFixed(2)}%`}</span>
          </div>
          <div className="h-4 overflow-hidden rounded-full bg-bg ring-1 ring-line">
            <div className="fill-move h-full rounded-full bg-gradient-to-r from-pink via-gold to-lime" style={{ width: `${p}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
            {!graduated && token?.sol_raised != null && <span>SOL raised <b className="num text-fg">{token.sol_raised.toFixed(2)}</b></span>}
            {!graduated && token?.velocity != null && <span>speed <b className="num text-fg">{token.velocity.toFixed(2)}%/min</b></span>}
            {!graduated && token?.eta_s != null && <span>ETA <b className="num text-fg">{dur(token.eta_s)}</b></span>}
            {token?.updated_at && <span suppressHydrationWarning>chain update {ago(token.updated_at)} ago</span>}
            <span>source: on-chain curve via Helius</span>
          </div>
        </div>
        <div className="card overflow-hidden p-2 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 pb-1 text-xs text-mute">
            <span className="flex flex-wrap items-baseline gap-x-2">
              {lastPrice != null && <b className="num text-lg text-fg">{price(lastPrice)}</b>}
              <span className="whitespace-nowrap">1m candles {live.length > 0 && <span className="text-lime">· live 1s stream</span>}</span>
            </span>
            <CgBadge />
          </div>
          {chartState === "empty" && candles.length === 0 && live.length === 0 ? (
            <div className="flex h-[340px] items-center justify-center text-sm text-mute">No CoinGecko candles for this pool yet</div>
          ) : (
            <LiveChart candles={candles} live={live} marks={marks} />
          )}
        </div>
        <div className="card p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="display text-xl">Trade tape</h2>
            <CgBadge />
          </div>
          {trades.length === 0 ? (
            <div className="py-6 text-center text-sm text-mute">Streaming CoinGecko trades while you watch…</div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="num w-full text-xs">
                <tbody>
                  {trades.map((tr) => (
                    <tr key={tr.tx} className="border-t border-line/60">
                      <td suppressHydrationWarning className="py-1 pl-1 text-mute">{ago(tr.t)}</td>
                      <td className={`font-bold ${tr.side === "buy" ? "text-lime" : "text-pink"}`}>{tr.side.toUpperCase()}</td>
                      <td className="text-right">{usd(tr.usd)}</td>
                      <td className="text-right text-mute">{price(tr.price_usd)}</td>
                      <td className="pr-1 text-right">
                        <a className="hover:text-lime" href={`https://solscan.io/tx/${tr.tx}`} target="_blank" rel="noreferrer">
                          {tr.wallet ? short(tr.wallet) : "tx"}
                          {tr.wallet && tr.wallet === token?.creator && <span className="ml-1 text-pink">DEV</span>}
                          {tr.wallet && token?.sniper_wallets?.includes(tr.wallet) && <span className="ml-1 text-warn">SNIPER</span>}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <div className="space-y-4">
        {lane && !graduated && (
          <div className="card space-y-3 p-4">
            <SafetyBadges l={lane} />
            <ScoreBox l={lane} />
          </div>
        )}
        <div className="card p-4 text-sm">
          <h2 className="display mb-2 text-xl">Stats</h2>
          <dl className="grid grid-cols-2 gap-y-1.5">
            <dt className="text-mute">Age</dt><dd suppressHydrationWarning className="num text-right">{token?.created_at ? ago(token.created_at) : grad?.created_at ? ago(grad.created_at) : "–"}</dd>
            <dt className="text-mute">Buyers / sellers 5m</dt><dd className="num text-right">{token?.buyers_m5 ?? "–"} / {token?.sellers_m5 ?? "–"}</dd>
            <dt className="text-mute">Buyers / sellers 24h</dt><dd className="num text-right">{token?.buyers_24h ?? "–"} / {token?.sellers_24h ?? "–"}</dd>
            <dt className="text-mute">Dev buy</dt><dd className="num text-right">{token?.dev_buy_pct != null ? `${token.dev_buy_pct.toFixed(2)}%` : "–"}</dd>
            <dt className="text-mute">Snipers (slot 0–1)</dt><dd className="num text-right">{token?.sniper_pct != null ? `${token.sniper_pct.toFixed(2)}% · ${token.snipers}w` : "–"}</dd>
            <dt className="text-mute">Top holder</dt><dd className="num text-right">{token?.top_holder_pct != null ? `${token.top_holder_pct.toFixed(2)}%` : "–"}</dd>
            <dt className="text-mute">Creator</dt>
            <dd className="num text-right">{token?.creator ? <a className="hover:text-lime" href={`https://solscan.io/account/${token.creator}`} target="_blank" rel="noreferrer">{short(token.creator)}</a> : "–"}</dd>
            <dt className="text-mute">Pool</dt>
            <dd className="num text-right">{pool ? <a className="hover:text-lime" href={`https://www.geckoterminal.com/solana/pools/${pool}`} target="_blank" rel="noreferrer">{short(pool)}</a> : "–"}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}

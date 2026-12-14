"use client";
import { useEffect, useRef } from "react";
import {
  createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, ColorType, CrosshairMode,
  type IChartApi, type ISeriesApi, type UTCTimestamp, type SeriesMarker, type Time,
} from "lightweight-charts";

export type Candle = [number, number, number, number, number, number];
export interface Mark {
  t: number; // unix s
  label: string;
  color: string;
  shape: "arrowUp" | "arrowDown" | "circle" | "square";
  above?: boolean;
}

function fmtPrice(p: number) {
  if (!isFinite(p)) return "";
  if (p >= 1) return p.toFixed(4);
  if (Math.abs(p) < 1e-15) return "0";
  if (p < 0) return ""; // margin below zero: no negative prices on the axis
  const n = Number(p.toPrecision(4));
  return n < 1e-4 ? n.toExponential(2) : String(n);
}

/** TradingView lightweight-charts: CoinGecko REST history + live 1s candles folded into 1-minute bars. */
export default function LiveChart({ candles, live, marks }: { candles: Candle[]; live: Candle[]; marks: Mark[] }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const vol = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersApi = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#555c80", fontFamily: "DM Mono, ui-monospace, monospace", attributionLogo: false },
      grid: { vertLines: { color: "#eef1f8" }, horzLines: { color: "#eef1f8" } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#d3d9ea", scaleMargins: { top: 0.12, bottom: 0.06 } },
      timeScale: { borderColor: "#d3d9ea", timeVisible: true, secondsVisible: false },
      localization: { priceFormatter: fmtPrice },
    });
    const s = c.addSeries(CandlestickSeries, {
      upColor: "#0e9a55", downColor: "#ff4f8f", borderVisible: false, wickUpColor: "#0e9a55", wickDownColor: "#ff4f8f",
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 1e-12 },
      autoscaleInfoProvider: (orig: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => {
        const r = orig();
        if (r?.priceRange) r.priceRange.minValue = Math.max(0, r.priceRange.minValue);
        return r;
      },
    });
    const v = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, color: "#d3d9ea", lastValueVisible: false, priceLineVisible: false });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });
    chart.current = c;
    series.current = s;
    vol.current = v;
    markersApi.current = createSeriesMarkers(s, []);
    return () => {
      c.remove();
      chart.current = null;
    };
  }, []);

  // full redraw when history or live set changes (live is small: last few minutes)
  useEffect(() => {
    const s = series.current, v = vol.current;
    if (!s || !v) return;
    const bars = new Map<number, Candle>();
    for (const k of candles) bars.set(k[0], [...k] as Candle);
    for (const k of [...live].sort((a, b) => a[0] - b[0])) {
      const m = Math.floor(k[0] / 60) * 60;
      const b = bars.get(m);
      if (!b) bars.set(m, [m, k[1], k[2], k[3], k[4], k[5]]);
      else {
        b[2] = Math.max(b[2], k[2]);
        b[3] = Math.min(b[3], k[3]);
        b[4] = k[4];
      }
    }
    const all = [...bars.values()].sort((a, b) => a[0] - b[0]);
    s.setData(all.map((c) => ({ time: c[0] as UTCTimestamp, open: c[1], high: c[2], low: c[3], close: c[4] })));
    v.setData(all.map((c) => ({ time: c[0] as UTCTimestamp, value: c[5], color: c[4] >= c[1] ? "rgba(14,154,85,.3)" : "rgba(255,79,143,.3)" })));
    if (all.length && candles.length && live.length === 0) chart.current?.timeScale().fitContent();
    const first = all[0]?.[0] ?? 0, last = all[all.length - 1]?.[0] ?? 0;
    const ms: SeriesMarker<Time>[] = marks
      .filter((m) => m.t >= first - 60 && m.t <= last + 60)
      .map((m) => ({
        time: (Math.floor(m.t / 60) * 60) as UTCTimestamp,
        position: (m.above ? "aboveBar" : "belowBar") as "aboveBar" | "belowBar",
        color: m.color,
        shape: m.shape,
        text: m.label,
      }))
      .sort((a, b) => (a.time as number) - (b.time as number));
    markersApi.current?.setMarkers(ms);
  }, [candles, live, marks]);

  return <div ref={box} className="h-[340px] w-full sm:h-[420px]" role="img" aria-label="Price chart, 1-minute candles from CoinGecko" />;
}

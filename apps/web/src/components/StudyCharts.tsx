"use client";
import { useState } from "react";

// Chart mark colors validated on the white surface (dataviz validator: lightness band, CVD ΔE 10.1, contrast >= 3:1 all pass).
export const PUMP_MARK = "#0e9a55";
export const DUMP_MARK = "#ff4f8f";

function Tip({ x, y, children }: { x: number | string; y: number; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-card px-2 py-1 text-xs text-ink shadow-xl" style={{ left: x, top: y - 6 }}>
      {children}
    </div>
  );
}

/** Survival: share of graduates still at/above the graduation price at each horizon (single series). */
export function SurvivalChart({ data }: { data: { label: string; n: number; above: number | null; median: number | null }[] }) {
  const [hov, setHov] = useState<number | null>(null);
  const W = 560, H = 240, pl = 36, pb = 28, pt = 14;
  const bw = (W - pl - 20) / data.length;
  const y = (v: number) => pt + (1 - v / 100) * (H - pt - pb);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Share of graduates above graduation price by horizon">
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={pl} x2={W - 10} y1={y(g)} y2={y(g)} stroke="#e3e7f1" strokeWidth="1" />
            <text x={pl - 6} y={y(g) + 4} textAnchor="end" fontSize="10" fill="#555c80">{g}%</text>
          </g>
        ))}
        <line x1={pl} x2={W - 10} y1={y(50)} y2={y(50)} stroke="#555c80" strokeDasharray="3 4" strokeWidth="1" />
        {data.map((d, i) => {
          const x = pl + i * bw + bw * 0.22;
          const w = bw * 0.56;
          const v = d.above ?? 0;
          return (
            <g key={d.label} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}>
              <rect x={pl + i * bw} y={pt} width={bw} height={H - pt - pb} fill="transparent" />
              {d.above != null && <rect x={x} y={y(v)} width={w} height={Math.max(0, y(0) - y(v))} rx="4" fill={PUMP_MARK} opacity={hov == null || hov === i ? 1 : 0.55} />}
              <text x={x + w / 2} y={d.above != null ? y(v) - 6 : y(0) - 6} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f1330">
                {d.above != null ? `${d.above.toFixed(0)}%` : "no data"}
              </text>
              <text x={x + w / 2} y={H - 9} textAnchor="middle" fontSize="11" fill="#555c80">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {hov != null && (
        <Tip x={`${((36 + hov * ((560 - 56) / data.length) + ((560 - 56) / data.length) / 2) / 560) * 100}%`} y={20}>
          <b>{data[hov].label}</b> · {data[hov].above?.toFixed(1) ?? "–"}% above graduation price · median {data[hov].median != null ? `${(data[hov].median! * 100).toFixed(1)}%` : "–"} · n={data[hov].n}
        </Tip>
      )}
    </div>
  );
}

/** Distribution of 1h-after-graduation returns, diverging: dump bins vs pump bins. */
export function ReturnHistogram({ bins }: { bins: { label: string; lo: number; hi: number; n: number }[] }) {
  const [hov, setHov] = useState<number | null>(null);
  const W = 560, H = 240, pl = 8, pb = 40, pt = 18;
  const max = Math.max(1, ...bins.map((b) => b.n));
  const total = bins.reduce((a, b) => a + b.n, 0) || 1;
  const bw = (W - pl * 2) / bins.length;
  const y = (v: number) => pt + (1 - v / max) * (H - pt - pb);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Distribution of 1-hour returns after graduation">
        <line x1={pl} x2={W - pl} y1={y(0)} y2={y(0)} stroke="#e3e7f1" />
        {bins.map((b, i) => {
          const x = pl + i * bw + 2;
          const w = bw - 4;
          const pump = b.lo >= 0;
          return (
            <g key={b.label} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}>
              <rect x={pl + i * bw} y={pt} width={bw} height={H - pt - pb} fill="transparent" />
              <rect x={x} y={y(b.n)} width={w} height={Math.max(0, y(0) - y(b.n))} rx="4" fill={pump ? PUMP_MARK : DUMP_MARK} opacity={hov == null || hov === i ? 1 : 0.55} />
              {b.n > 0 && (hov === i || b.n === max) && (
                <text x={x + w / 2} y={y(b.n) - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f1330">{((b.n / total) * 100).toFixed(0)}%</text>
              )}
              <text x={x + w / 2} y={H - 24} textAnchor="middle" fontSize="9.5" fill="#555c80">{b.label}</text>
            </g>
          );
        })}
        <text x={pl + bw * 2} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f1330">◀ DUMPED</text>
        <text x={W - pl - bw * 2} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f1330">PUMPED ▶</text>
      </svg>
      {hov != null && (
        <Tip x={`${((pl + hov * bw + bw / 2) / W) * 100}%`} y={20}>
          1h return {bins[hov].label}: <b>{bins[hov].n}</b> tokens ({((bins[hov].n / total) * 100).toFixed(1)}%)
        </Tip>
      )}
    </div>
  );
}

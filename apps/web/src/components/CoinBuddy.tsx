"use client";
import { useEffect, useId, useState } from "react";
import { img as cdn } from "@/lib/format";

/** Deterministic fallback face colors from the mint (used only when no creator logo is available). */
function hashHue(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

function Leg({ cls, dx, gold }: { cls: string; dx: number; gold: string }) {
  const d = `M${60 + dx} 76 C${60 + dx} 86 ${59 + dx} 91 ${58 + dx} 97`;
  return (
    <g className={cls}>
      <path d={d} stroke="#0b0f1c" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d={d} stroke="#f4f6ff" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <rect x={53 + dx} y={93} width="10" height="5" rx="2" fill={gold} stroke="#0b0f1c" strokeWidth="1.5" />
      <path
        d={`M${50 + dx} 104 Q${49 + dx} 96 ${58 + dx} 96 L${66 + dx} 97 Q${74 + dx} 99 ${73 + dx} 104 Z`}
        fill="#fbfcff"
        stroke="#0b0f1c"
        strokeWidth="2"
      />
      <path d={`M${50 + dx} 104 L${73 + dx} 104`} stroke="#9aa3c2" strokeWidth="2" />
    </g>
  );
}

/**
 * POD "coin buddy": an original gold-coin runner drawn in SVG. The token's creator-uploaded logo
 * (Helius DAS / CoinGecko, served through an image CDN) fills the coin face.
 * step = seconds per stride (smaller = faster); idle pauses the run cycle.
 */
export default function CoinBuddy({
  image,
  mint,
  symbol,
  size = 84,
  step = 0.36,
  idle = false,
  className = "",
}: {
  image: string | null | undefined;
  mint: string;
  symbol?: string | null;
  size?: number;
  step?: number;
  idle?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const u = cdn(image, 128);
    if (!u) return;
    let alive = true;
    const im = new Image();
    im.onload = () => alive && setSrc(u);
    im.src = u;
    return () => {
      alive = false;
    };
  }, [image]);
  const hue = hashHue(mint);
  const initials = (symbol || "?").replace(/^\$/, "").slice(0, 3).toUpperCase();
  const gold = `url(#g${uid})`;
  return (
    <svg
      width={size}
      height={size * (110 / 120)}
      viewBox="0 0 120 110"
      className={`cb ${idle ? "idle" : ""} ${className}`}
      style={{ ["--cb-step" as string]: `${step}s`, overflow: "visible" }}
      role="img"
      aria-label={symbol ? `$${symbol} runner` : "runner"}
    >
      <defs>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe27a" />
          <stop offset="0.45" stopColor="#f6c235" />
          <stop offset="1" stopColor="#c98a0e" />
        </linearGradient>
        <linearGradient id={`f${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 85% 62%)`} />
          <stop offset="1" stopColor={`hsl(${(hue + 60) % 360} 80% 42%)`} />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <circle cx="64" cy="47" r="22.5" />
        </clipPath>
      </defs>
      <g className="cb-speed" stroke="#3b5bb5" strokeWidth="3" strokeLinecap="round">
        <line x1="6" y1="30" x2="26" y2="30" />
        <line x1="2" y1="42" x2="24" y2="42" stroke="#f6c235" />
        <line x1="8" y1="55" x2="26" y2="55" />
        <line x1="4" y1="67" x2="22" y2="67" stroke="#f6c235" />
      </g>
      <g className="cb-body">
        <Leg cls="cb-legB" dx={-6} gold={gold} />
        <g className="cb-armA">
          <path d="M37 50 C28 50 24 56 22 62" stroke="#0b0f1c" strokeWidth="8.5" fill="none" strokeLinecap="round" />
          <path d="M37 50 C28 50 24 56 22 62" stroke={gold} strokeWidth="5" fill="none" strokeLinecap="round" />
          <circle cx="21" cy="64" r="6.5" fill="#fbfcff" stroke="#0b0f1c" strokeWidth="2" />
        </g>
        <circle cx="60.5" cy="48" r="31" fill="#b07806" stroke="#0b0f1c" strokeWidth="2.5" />
        <circle cx="64" cy="47" r="31" fill={gold} stroke="#0b0f1c" strokeWidth="2.5" />
        <circle cx="64" cy="47" r="25.5" fill="#d9a21a" stroke="#8a5d05" strokeWidth="1.5" />
        {src ? (
          <image href={src} x="41.5" y="24.5" width="45" height="45" clipPath={`url(#c${uid})`} preserveAspectRatio="xMidYMid slice" />
        ) : (
          <g clipPath={`url(#c${uid})`}>
            <rect x="41" y="24" width="46" height="46" fill={`url(#f${uid})`} />
            <text x="64" y="52" textAnchor="middle" fontSize={initials.length > 2 ? 12 : 15} fontWeight="800" fill="#fff" fontFamily="system-ui">
              {initials}
            </text>
          </g>
        )}
        <circle cx="64" cy="47" r="22.5" fill="none" stroke="#0b0f1c" strokeWidth="2" />
        <path d="M44 33 A26 26 0 0 1 60 22" stroke="#fff8d6" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.9" />
        <Leg cls="cb-legA" dx={6} gold={gold} />
        <g className="cb-armB">
          <path d="M91 50 C100 51 104 57 105 63" stroke="#0b0f1c" strokeWidth="8.5" fill="none" strokeLinecap="round" />
          <path d="M91 50 C100 51 104 57 105 63" stroke={gold} strokeWidth="5" fill="none" strokeLinecap="round" />
          <circle cx="106" cy="65" r="6.5" fill="#fbfcff" stroke="#0b0f1c" strokeWidth="2" />
        </g>
      </g>
    </svg>
  );
}

/** Static round logo (same image pipeline) for cards and tables. */
export function TokenLogo({ image, mint, symbol, size = 40 }: { image: string | null | undefined; mint: string; symbol?: string | null; size?: number }) {
  const [ok, setOk] = useState(true);
  const u = cdn(image, size * 2);
  const hue = hashHue(mint);
  if (u && ok)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={u} alt="" width={size} height={size} onError={() => setOk(false)} className="shrink-0 rounded-full bg-panel2 object-cover ring-2 ring-gold/70" style={{ width: size, height: size }} />;
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ring-2 ring-gold/70"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue} 85% 60%), hsl(${(hue + 60) % 360} 80% 40%))` }}
    >
      {(symbol || "?").slice(0, 3).toUpperCase()}
    </span>
  );
}

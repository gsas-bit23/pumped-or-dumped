"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "motion/react";
import { TokenLogo } from "./CoinBuddy";
import { ret, sym } from "@/lib/format";
import { useReducedMotion } from "@/lib/useNarrow";
import type { GradRow } from "@/lib/types";

/** Cycles through the latest real 1h verdicts: camera flash, then the PUMPED / DUMPED stamp slams down. */
export default function PhotoFinish({ rows }: { rows: GradRow[] }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce || rows.length < 2) return;
    const h = setInterval(() => setI((x) => (x + 1) % rows.length), 2800);
    return () => clearInterval(h);
  }, [reduce, rows.length]);
  const g = rows[i];
  if (!g) return null;
  const pump = g.verdict === "PUMPED";
  return (
    <LazyMotion features={domAnimation}>
      <div className="card relative overflow-hidden p-3" aria-live="off">
        <div className="mb-2 flex items-center justify-between">
          <span className="kicker text-ink2">📸 Photo finish · 1 hour after graduating</span>
          <span className="num text-[11px] text-mute">{i + 1}/{rows.length}</span>
        </div>
        <div className="relative h-[86px]">
          <AnimatePresence mode="wait" initial={false}>
            <m.a
              key={g.mint}
              href={`/t/${g.mint}`}
              className="absolute inset-0 flex items-center gap-3 rounded-xl bg-paper px-3"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.25 }}
            >
              <TokenLogo image={g.image} mint={g.mint} symbol={g.symbol} size={52} />
              <div className="min-w-0 flex-1">
                <div className="display truncate text-lg">${sym(g.symbol)}</div>
                <div className="text-sm text-ink2">
                  1h later <b className={`num ${pump ? "text-pumpink" : "text-dumpink"}`}>{ret(g.ret_1h)}</b>
                </div>
              </div>
              <m.span
                className={`stamp ${pump ? "stamp-pump" : "stamp-dump"} px-2 py-1 text-base sm:text-lg`}
                style={{ animation: "none" }}
                initial={{ scale: 2.4, rotate: -16, opacity: 0 }}
                animate={{ scale: 1, rotate: -9, opacity: 1 }}
                transition={{ delay: 0.35, type: "spring", stiffness: 520, damping: 18 }}
              >
                {g.verdict}
              </m.span>
              <m.span
                className="pointer-events-none absolute inset-0 rounded-xl bg-white"
                initial={{ opacity: 0.95 }}
                animate={{ opacity: 0 }}
                transition={{ delay: 0.3, duration: 0.5 }}
                aria-hidden
              />
            </m.a>
          </AnimatePresence>
        </div>
      </div>
    </LazyMotion>
  );
}

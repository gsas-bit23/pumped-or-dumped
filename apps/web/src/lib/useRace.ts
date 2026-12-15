"use client";
// One shared Realtime subscription to the race frame (pod_radar id=race) for every component on the page.
import { useEffect, useState } from "react";
import { supa } from "./supa";
import type { Frame } from "./types";

let current: Frame | null = null;
let lastRx = 0;
const subs = new Set<(f: Frame) => void>();
let stop: (() => void) | null = null;

function publish(f: Frame) {
  current = f;
  lastRx = Date.now();
  subs.forEach((s) => s(f));
}

function start() {
  const s = supa();
  const ch = s
    .channel("race")
    .on("postgres_changes", { event: "*", schema: "public", table: "pod_radar", filter: "id=eq.race", select: ["frame"] }, (msg) => {
      const fr = (msg.new as { frame?: Frame })?.frame;
      if (fr) publish(fr);
    })
    .subscribe();
  // fallback poll when Realtime is quiet (e.g. websockets blocked)
  const poll = setInterval(async () => {
    if (Date.now() - lastRx < 8000) return;
    const { data } = await s.from("pod_radar").select("frame").eq("id", "race").maybeSingle();
    if (data?.frame) publish(data.frame as Frame);
  }, 4000);
  return () => {
    clearInterval(poll);
    s.removeChannel(ch);
  };
}

export function useRace(initial: Frame | null): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(() => current ?? initial);
  useEffect(() => {
    if (!current && initial) current = initial;
    subs.add(setFrame);
    if (!stop) stop = start();
    return () => {
      subs.delete(setFrame);
      if (subs.size === 0 && stop) {
        stop();
        stop = null;
      }
    };
  }, [initial]);
  return frame;
}

/** Re-render every `ms` so "x ago" labels stay fresh. */
export function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const h = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(h);
  }, [ms]);
}

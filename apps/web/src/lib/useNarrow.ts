"use client";
import { useSyncExternalStore } from "react";

const q = "(max-width: 640px)";
const sub = (cb: () => void) => {
  const mq = window.matchMedia(q);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** True on phone-width screens. Server snapshot = false (desktop layout), corrected right after hydration. */
export function useNarrow(): boolean {
  return useSyncExternalStore(sub, () => window.matchMedia(q).matches, () => false);
}

const rq = "(prefers-reduced-motion: reduce)";
const subR = (cb: () => void) => {
  const mq = window.matchMedia(rq);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subR, () => window.matchMedia(rq).matches, () => false);
}

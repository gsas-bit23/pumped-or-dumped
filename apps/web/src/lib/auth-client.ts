"use client";
// Tiny client-side session store shared by header + watch buttons.
import { useEffect, useState } from "react";

let current: string | null | undefined;
let inflight: Promise<string | null> | null = null;
const EVT = "pod-auth";

export function fetchMe(force = false): Promise<string | null> {
  if (!force && current !== undefined) return Promise.resolve(current);
  if (!force && inflight) return inflight;
  inflight = fetch("/api/auth/me", { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => (current = d.wallet ?? null))
    .catch(() => (current = null))
    .finally(() => (inflight = null));
  return inflight;
}

export function setMe(w: string | null) {
  current = w;
  window.dispatchEvent(new CustomEvent(EVT));
}

export function useMe() {
  const [me, set] = useState<string | null | undefined>(current);
  useEffect(() => {
    let alive = true;
    fetchMe().then((w) => alive && set(w));
    const h = () => set(current);
    window.addEventListener(EVT, h);
    return () => {
      alive = false;
      window.removeEventListener(EVT, h);
    };
  }, []);
  return me;
}

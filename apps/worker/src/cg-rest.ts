import { CG_REST, env, log, sleep } from "./env.ts";
import { countRest, level } from "./usage.ts";
import { restAllowed } from "@pod/shared/budget";

let inflight = 0;
const MAX_CONCURRENCY = 4;
const recent: number[] = [];
const MAX_PER_MIN = 120; // well below the 500 rpm plan limit

/** CoinGecko REST GET. Every call is counted (1 credit). key = endpoint label for usage stats. */
export async function cg<T = any>(path: string, key: string, opts: { essential?: boolean } = {}): Promise<T | null> {
  if (!restAllowed(level(), opts.essential)) return null;
  while (inflight >= MAX_CONCURRENCY) await sleep(50);
  for (;;) {
    const now = Date.now();
    while (recent.length && recent[0] < now - 60_000) recent.shift();
    if (recent.length < MAX_PER_MIN) break;
    await sleep(500);
  }
  inflight++;
  recent.push(Date.now());
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      countRest(key);
      const r = await fetch(CG_REST + path, {
        headers: { "x-cg-pro-api-key": env.cgKey, accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      }).catch((e) => {
        log("cg fetch error", key, (e as Error).message);
        return null;
      });
      if (!r) continue;
      if (r.status === 429) {
        await sleep(3000);
        continue;
      }
      if (r.status === 404) return null;
      if (!r.ok) {
        log("cg http", r.status, key, (await r.text()).slice(0, 160));
        return null;
      }
      return (await r.json()) as T;
    }
    return null;
  } finally {
    inflight--;
  }
}

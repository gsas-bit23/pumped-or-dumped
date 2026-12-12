import Link from "next/link";
import { sel } from "@/lib/db";
import { median, quant } from "@/lib/study";
import { POD_PROGRAM_ID, ATTEST_AUTHORITY, configPda } from "@pod/shared/pod-program";
import CgBadge from "@/components/CgBadge";

export const revalidate = 60;
export const metadata = { title: "Docs — POD" };

const H = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="display scroll-mt-24 pt-6 text-3xl text-lime">{children}</h2>
);
const Code = ({ children }: { children: React.ReactNode }) => <code className="num rounded bg-panel2 px-1.5 py-0.5 text-[0.85em]">{children}</code>;
const ex = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

function Box({ t, s, c }: { t: string; s: string; c: string }) {
  return (
    <div className={`rounded-2xl border p-3 text-center ${c}`}>
      <div className="font-bold">{t}</div>
      <div className="text-[11px] text-mute">{s}</div>
    </div>
  );
}

async function data() {
  const day = new Date().toISOString().slice(0, 10);
  const [grad, trade, usage, health, key] = await Promise.all([
    sel<{ lag_ms: number }>("pod_latency?kind=eq.graduation&select=lag_ms&order=created_at.desc&limit=2000").catch(() => []),
    sel<{ lag_ms: number }>("pod_latency?kind=eq.trade&select=lag_ms&order=created_at.desc&limit=2000").catch(() => []),
    sel<{ day: string; src: string; ws: Record<string, number>; rest: number; credits: number }>("pod_usage?select=day,src,ws,rest,credits&order=day.desc&limit=40").catch(() => []),
    sel<{ v: { rates_per_s?: Record<string, number>; sockets?: { helius?: { subs?: number } } } }>("pod_kv?k=eq.health&select=v").catch(() => []),
    sel<{ v: { used?: number; checked_at?: string } }>("pod_kv?k=eq.cg_key&select=v").catch(() => []),
  ]);
  const g = grad.map((r) => r.lag_ms), t = trade.map((r) => r.lag_ms);
  return {
    grad: { n: g.length, p50: median(g), p90: quant(g, 0.9), first: g.length ? (g.filter((x) => x >= 0).length / g.length) * 100 : null },
    trade: { n: t.length, p10: quant(t, 0.1), p50: median(t), p90: quant(t, 0.9) },
    usage,
    today: usage.filter((u) => u.day === day).reduce((a, u) => a + Number(u.credits), 0),
    rates: health[0]?.v?.rates_per_s ?? {},
    heliusSubs: health[0]?.v?.sockets?.helius?.subs ?? null,
    key: key[0]?.v ?? null,
  };
}
const s = (ms: number | null) => (ms == null ? "–" : `${(ms / 1000).toFixed(2)}s`);

export default async function Docs() {
  const d = await data();
  const days = [...new Set(d.usage.map((u) => u.day))].slice(0, 7);
  return (
    <article className="mx-auto max-w-4xl space-y-3 leading-relaxed text-fg/90 [&_li]:my-1 [&_p]:my-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="display text-5xl">How POD works</h1>
        <CgBadge />
      </div>
      <p>
        <b>POD — Pumped or Dumped</b> is a live radar of pump.fun memecoins racing up their bonding curves, plus a survival study of what
        tokens do after they graduate. Every number comes from the <b>CoinGecko API</b> or the <b>Solana chain via Helius</b>; when data is missing the UI says
        so. Mainnet is read-only. Calls are recorded on Solana devnet.
      </p>
      <nav className="flex flex-wrap gap-2 text-sm">
        {[["arch", "Architecture"], ["sources", "Data sources"], ["race", "Race math"], ["score", "Likely score"], ["rule", "PUMPED rule"], ["study", "Study method"], ["calls", "Calls (devnet)"], ["latency", "Latency"], ["budget", "Credit budget"], ["limits", "Limits"], ["hosting", "Hosting"]].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="chip px-3 py-1 hover:border-lime">{l}</a>
        ))}
      </nav>

      <H id="arch">Architecture</H>
      <div className="card space-y-3 p-4 text-sm">
        <div className="grid gap-2 sm:grid-cols-2">
          <Box t="CoinGecko WebSocket" s="G4 new tokens + graduations · G5 pool stats · G2 trades / G3 1s candles on demand" c="border-lime/40" />
          <Box t="Helius (Solana mainnet)" s="accountSubscribe curves · logsSubscribe migrations · DAS · RPC · Enhanced WS" c="border-pink/40" />
        </div>
        <div className="text-center text-mute">▼ one always-on worker (Node 24, plain ws + fetch) ▼</div>
        <Box t="POD worker" s="race state · velocity/ETA · graduation race CG vs Helius · enrichment · survival study · call grader · credit kill-switch · /health" c="border-gold/50" />
        <div className="text-center text-mute">▼ secret-checked RPC (pod_ingest) ▼</div>
        <Box t="Supabase Postgres + Realtime" s="pod_radar frame (2s) · pod_tokens · pod_graduations · pod_trades · pod_candles · pod_calls · pod_usage" c="border-line" />
        <div className="text-center text-mute">▼ Realtime (anon, read-only RLS) + server reads ▼</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Box t="Next.js on Vercel" s="race · token page · study · calls · docs · OG cards · cached CoinGecko REST" c="border-line" />
          <Box t="Solana devnet program" s="make_call (user signs + pays, attester co-signs) · resolve_call (attester)" c="border-line" />
        </div>
        <p className="text-xs text-mute">
          Viewing a token page upserts <Code>pod_watch</Code> (TTL 90s, heartbeat 30s). The worker streams CoinGecko G2/G3 for at most 5 watched pools and drops them when
          the TTL lapses. The race UI subscribes to one row (<Code>pod_radar</Code>) that the worker rewrites every 2s, so Realtime traffic stays ~0.5 msg/s per viewer.
        </p>
      </div>

      <H id="sources">Data sources</H>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-mute"><th className="py-1">Source</th><th>What</th><th>Powers</th></tr></thead>
          <tbody className="[&_td]:border-t [&_td]:border-line/60 [&_td]:py-1.5 [&_td]:pr-3 [&_td]:align-top">
            <tr><td>CoinGecko WS <Code>OnchainNewToken</Code> (G4)</td><td>solana · launchpad_new + launchpad_graduated</td><td>race universe (every launch, ~1/s) · graduation timestamps</td></tr>
            <tr><td>CoinGecko WS <Code>OnchainPoolStats</Code> (G5)</td><td>curve pools of the ≤12 race lanes</td><td>buyers vs sellers (5m) · score input</td></tr>
            <tr><td>CoinGecko WS <Code>OnchainTrade</Code> (G2)</td><td>watched pools only (≤5)</td><td>trade tape · dev-sell + sniper markers · trade latency race</td></tr>
            <tr><td>CoinGecko WS <Code>OnchainOHLCV</Code> (G3, 1s)</td><td>watched pools only (≤5)</td><td>live chart candles</td></tr>
            <tr><td>CoinGecko REST <Code>/onchain/networks/solana/pools/&#123;pool&#125;/ohlcv/minute</Code></td><td>1m / 5m / 15m candles</td><td>chart history · study returns at +5m/+1h/+6h/+24h</td></tr>
            <tr><td>CoinGecko REST <Code>/onchain/networks/solana/pools/multi/&#123;addrs&#125;</Code></td><td>≤30 pools per call</td><td>24h buyers on curve pools · liquidity at graduation / +24h · token creation time (backfill)</td></tr>
            <tr><td>CoinGecko REST <Code>/onchain/pools/megafilter</Code></td><td>dexes=pumpswap, per pool-age hour</td><td>study backfill (PumpSwap pools 25h–7d old)</td></tr>
            <tr><td>CoinGecko REST <Code>/onchain/networks/solana/tokens/&#123;mint&#125;/pools</Code></td><td>token pools</td><td>post-graduation pool when G4 had none</td></tr>
            <tr><td>CoinGecko REST <Code>/onchain/simple/networks/solana/token_price</Code>, <Code>/simple/price</Code>, <Code>/key</Code></td><td>prices · usage</td><td>call entry price · SOL/USD · credit monitoring</td></tr>
            <tr><td>Helius <Code>accountSubscribe</Code></td><td>≤150 curve accounts</td><td>true curve %, SOL raised, price, velocity, ETA, `complete` flag</td></tr>
            <tr><td>Helius <Code>getMultipleAccounts</Code></td><td>100/call sweep</td><td>candidate curves (fresh launches), mint/freeze authority, backfill verification</td></tr>
            <tr><td>Helius <Code>logsSubscribe</Code> (mentions pump.fun migration authority)</td><td>migration txs</td><td>graduation detection for every pump.fun token</td></tr>
            <tr><td>Helius DAS <Code>getAssetBatch</Code></td><td>≤100 ids/call</td><td>creator logo (coin-buddy face), name, symbol</td></tr>
            <tr><td>Helius <Code>getSignaturesForAddress</Code> + <Code>getTransaction</Code></td><td>first slots of a curve</td><td>dev buy %, sniper share</td></tr>
            <tr><td>Helius <Code>getTokenLargestAccounts</Code></td><td>lanes only</td><td>top holder %</td></tr>
            <tr><td>Helius Enhanced WS <Code>transactionSubscribe</Code></td><td>watched pools only</td><td>chain-side timestamps for the trade latency race</td></tr>
          </tbody>
        </table>
      </div>

      <H id="race">Race math</H>
      <ul className="list-disc pl-5">
        <li><b>Curve %</b> = 1 − realTokenReserves / 793,100,000 (6 decimals) from the pump.fun bonding-curve account (layout: u64 LE virtualToken@8, virtualSol@16, realToken@24, realSol@32, supply@40, complete@48, creator@49, mayhem@81). <Code>virtualToken − realToken</Code> is a constant 279.9M on every curve (verified live).</li>
        <li><b>SOL raised</b> = realSolReserves. <b>Price</b> = virtualSol / virtualToken.</li>
        <li><b>Velocity</b> (%/min) = least-squares slope of curve % over the last 120 s (needs ≥8 s of samples); a “still here” sample every 5 s lets it decay to 0 when trading stops. <b>ETA</b> = (100 − %) / velocity.</li>
        <li><b>Lanes</b>: the 12 curves with the smallest ETA (moving in the last 10 min); the rest by curve %. Candidates: every G4 launch is swept for 5 min; those past 3% are stored and the top 150 get push updates.</li>
        <li><b>Dev buy</b> = tokens the creator received in the creation slot and the next slot, % of mint supply. <b>Sniper share</b> = tokens other wallets received in those two slots (~0.8 s). Pump.fun <b>Mayhem mode</b> mints 1B extra tokens to an agent at creation; that allocation is excluded from snipers and top-holder.</li>
        <li><b>Top holder</b> = largest token account excluding the curve&apos;s own account (and the Mayhem agent), % of supply.</li>
        <li><b>Graduation</b>: first of (a) curve <Code>complete</Code> flag via accountSubscribe, (b) migration tx via logsSubscribe, (c) CoinGecko G4 <Code>launchpad_graduated</Code>. All three are timestamped on receipt by the same process.</li>
      </ul>

      <H id="score">Likely PUMP / Likely DUMP score</H>
      <p>A transparent heuristic, not a prediction model. Start at 50, add points per signal that has data, clamp 0–100. Score &gt; 50 → <b className="text-lime">LIKELY PUMP</b>, else <b className="text-pink">LIKELY DUMP</b>.</p>
      <table className="w-full text-sm">
        <tbody className="[&_td]:border-t [&_td]:border-line/60 [&_td]:py-1">
          <tr><td>Fill speed</td><td className="num">≥5%/min +15 · ≥2 +8 · ≥0.5 0 · else −10</td></tr>
          <tr><td>Buyers vs sellers 5m (G5)</td><td className="num">buyer share ≥60% +10 · ≤40% −10</td></tr>
          <tr><td>Sniper share</td><td className="num">≥20% −15 · ≥10% −8 · &lt;3% +5</td></tr>
          <tr><td>Dev buy</td><td className="num">≥10% −10 · ≥5% −5</td></tr>
          <tr><td>Top holder</td><td className="num">≥10% −10 · ≥5% −5 · else +3</td></tr>
          <tr><td>Mint / freeze authority</td><td className="num">active −25 each</td></tr>
        </tbody>
      </table>
      <p className="text-sm text-mute">Badges use the same thresholds: green / yellow / red. Code: <Code>packages/shared/src/rules.ts</Code>.</p>

      <H id="rule">The PUMPED / DUMPED rule</H>
      <p className="card p-4">
        Entry price <b>p0</b> = open of the first 1-minute CoinGecko candle of the post-graduation pool at or after the graduation minute.
        A graduate is <b className="text-lime">PUMPED</b> if the CoinGecko close <b>1 hour after graduation</b> is above p0 (return &gt; 0); otherwise <b className="text-pink">DUMPED</b>.
        No candles → pending / “no data”. The same rule grades devnet calls and every stamp in the UI.
      </p>
      <p className="text-sm text-mute">Why 1 hour: it matures fast enough for a live cohort, and it is after the first-minutes chaos. +5m, +6h and +24h are reported alongside. Sanity check: the median p0 of the cohort matches the theoretical final pump.fun curve price (115 SOL / 279.9M tokens × SOL/USD).</p>

      <H id="study">Study method</H>
      <ul className="list-disc pl-5">
        <li><b>Live cohort</b>: every pump.fun graduation the worker observes. At +6 min: pool liquidity + curve-pool 24h buyers (pools/multi). At +62 min: 1m OHLCV → p0, +5m, +1h, peak, max drawdown, verdict. At +6h: 5m OHLCV → +6h. At +24h: 15m OHLCV → +24h, 24h peak/drawdown, liquidity retained.</li>
        <li><b>Backfill</b>: PumpSwap pools created 25 h – 7 days ago from the CoinGecko megafilter (one query per pool-age hour, <Code>reserve_in_usd_min=100</Code> to skip spam pools), kept only if the base mint&apos;s pump.fun curve PDA exists on-chain and is <Code>complete</Code>. Graduation time = pool creation; creation time = curve pool creation (CoinGecko). Returns from two OHLCV calls. Budget ≤ 30k credits.</li>
        <li><b>Returns</b> use the last candle that closed at or before the horizon (no candle = no trade = unchanged). Max drawdown = min low / p0 − 1.</li>
        <li><b>Bias notes</b>: backfill rows lack dev/sniper/buyer data (shown as no data); the $100 reserve floor can drop fully drained pools; slices with small n are noisy.</li>
      </ul>

      <H id="calls">Graduation calls (Solana devnet)</H>
      <ul className="list-disc pl-5">
        <li>Sign in = sign a nonce message (tweetnacl verify, HMAC nonce, httpOnly cookie). No transaction.</li>
        <li>Calling: the server builds <Code>make_call</Code>, attests the CoinGecko entry price and Helius curve % and co-signs as attest authority (attestation must be &lt;120 s old on-chain); <b>your wallet signs and pays</b> the devnet fee + rent for the Call PDA <Code>[&quot;call&quot;, caller, mint, kind]</Code>.</li>
        <li>Kinds: <b>PUMPED</b> wins if the token graduates within 24 h and is PUMPED by the rule; <b>DUMPED</b> wins if it does not graduate within 24 h or is DUMPED; <b>GRADS ≤30M</b> wins if it graduates within 30 min. Calls on already-graduated tokens are void.</li>
        <li>The worker mirrors program accounts (getProgramAccounts) into <Code>pod_calls</Code>, grades with the same code, and writes <Code>resolve_call</Code> (status, exit price, return bps) on-chain.</li>
        <li>Program <a className="underline" href={ex(POD_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer"><Code>{POD_PROGRAM_ID.toBase58()}</Code></a> · config <a className="underline" href={ex(configPda().toBase58())} target="_blank" rel="noreferrer"><Code>{configPda().toBase58()}</Code></a> · attest authority <Code>{ATTEST_AUTHORITY.toBase58()}</Code>.</li>
      </ul>

      <H id="latency">Latency findings (live, from this deployment&apos;s worker)</H>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="card p-4">
          <div className="text-xs text-mute">Graduations · Helius vs CoinGecko G4</div>
          <div className="num mt-1 text-3xl font-bold text-lime">{d.grad.first != null ? `${d.grad.first.toFixed(0)}%` : "–"} <span className="text-base text-mute">Helius first</span></div>
          <div className="num text-sm">median lead {s(d.grad.p50)} · p90 {s(d.grad.p90)} · n={d.grad.n}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-mute">Trades · CoinGecko G2 arrival after Helius (processed)</div>
          <div className="num mt-1 text-3xl font-bold">{s(d.trade.p50)} <span className="text-base text-mute">median</span></div>
          <div className="num text-sm">p10 {s(d.trade.p10)} · p90 {s(d.trade.p90)} · n={d.trade.n}</div>
        </div>
      </div>
      <p className="text-sm text-mute">Both sides are timestamped on receipt by the same worker process (same clock). Lag = CoinGecko receive − Helius receive. Use Helius for “what just happened”, CoinGecko for what it means (USD prices, pool stats, history).</p>

      <H id="budget">CoinGecko credit budget</H>
      <ul className="list-disc pl-5 text-sm">
        <li>1 credit per REST call, 0.1 per WebSocket message. The worker counts both, writes daily totals to <Code>pod_usage</Code>, and checks <Code>/key</Code> hourly.</li>
        <li>One G4 subscription (~0.8 msg/s), G5 capped to the 12 lanes, G2/G3 only for watched tokens (≤5, TTL). REST cached in Supabase (chart history 30 s).</li>
        <li>Kill-switch <Code>CG_DAILY_CREDIT_CAP</Code> (default 25,000/day): at 80% G5 is dropped; at 100% G5/G2/G3 are dropped and REST serves cache only. G4 always stays.</li>
      </ul>
      <div className="card overflow-x-auto p-3">
        <table className="num w-full text-xs">
          <thead><tr className="text-left text-mute"><th>day (UTC)</th><th>source</th><th className="text-right">WS msgs</th><th className="text-right">REST</th><th className="text-right">credits</th></tr></thead>
          <tbody>
            {d.usage.filter((u) => days.includes(u.day)).map((u) => (
              <tr key={u.day + u.src} className="border-t border-line/60">
                <td className="py-1">{u.day}</td><td>{u.src}</td>
                <td className="text-right">{Object.values(u.ws ?? {}).reduce((a, b) => a + Number(b), 0)}</td>
                <td className="text-right">{u.rest}</td><td className="text-right">{Number(u.credits).toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 text-xs text-mute">
          today {d.today.toFixed(0)} credits · live rates {Object.entries(d.rates).map(([k, v]) => `${k} ${v}/s`).join(" · ") || "–"}
          {d.key?.used != null && <> · key month-to-date {d.key.used.toLocaleString()} credits</>} · <Link className="underline" href="/api/health">/api/health</Link>
        </div>
      </div>

      <H id="limits">Limits</H>
      <ul className="list-disc pl-5 text-sm">
        <li>pump.fun only (Meteora DBC launches arrive on G4 but use per-config thresholds; not raced yet). Other launchpads appear in graduation counts only.</li>
        <li>At most 150 curves get push updates; a quiet token that suddenly pumps is caught by the sweep within 30 s–2 min.</li>
        <li>Sniper/dev stats need the first slots of a curve&apos;s history; very busy curves (&gt;5,000 txs before enrichment) show no data.</li>
        <li>Brand-new tokens have no CoinGecko price for a few minutes; call entry price then falls back to curve price × CoinGecko SOL/USD.</li>
        <li>The score is a transparent heuristic; it is not trained and not advice. Devnet calls have no money at stake.</li>
      </ul>

      <H id="hosting">Hosting the worker</H>
      <ul className="list-disc pl-5 text-sm">
        <li><b>Recommended: Northflank Sandbox</b> — 2 always-on services, no sleeping, up to $20/mo of resources, card required at signup (<a className="underline" href="https://northflank.com/pricing" target="_blank" rel="noreferrer">pricing</a>). Uses <Code>apps/worker/Dockerfile</Code>; steps in <Code>deploy/northflank.md</Code>.</li>
        <li>Render free web service: spins down after 15 min without <i>inbound</i> traffic (outbound sockets don&apos;t count), 750 free instance-hours/month (<a className="underline" href="https://render.com/docs/free" target="_blank" rel="noreferrer">docs</a>). Works with a pg_cron + pg_net ping every 10 min (≈744 h/month). <Code>render.yaml</Code> included.</li>
        <li>Koyeb free instance: scales to zero after 1 h without traffic, cannot be disabled (<a className="underline" href="https://www.koyeb.com/docs/run-and-scale/scale-to-zero" target="_blank" rel="noreferrer">docs</a>) — needs a pinger too.</li>
        <li>Cloudflare Durable Objects (free): 13,000 GB-s/day fits one 128 MB object 24/7, but outbound connections keep an object alive for max 15 min each (<a className="underline" href="https://developers.cloudflare.com/durable-objects/platform/pricing" target="_blank" rel="noreferrer">pricing</a>) and the worker would need a rewrite.</li>
        <li>Railway free: $1–5/month of usage, idle services sleep (<a className="underline" href="https://docs.railway.com/pricing/free-plan" target="_blank" rel="noreferrer">docs</a>). Fly.io: verify current free plan on their pricing page.</li>
      </ul>
      <p className="pt-4 text-xs text-mute">Data by CoinGecko API · Solana data via Helius · not financial advice</p>
    </article>
  );
}

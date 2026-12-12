# POD — Pumped or Dumped

**A live race of every pump.fun memecoin climbing its bonding curve, plus a survival study of what graduates really do next. Built on CoinGecko API × Solana.**

Superteam *Long Tail* hackathon (CoinGecko API × Solana) · **Analytics, Data & Media** track.
Everything in this repository was built from **Dec 1 2026** during the Long Tail hackathon; this fresh repo was created on **Dec 13 2026**.

| Race (home) | Token card |
|---|---|
| ![race](docs/screenshots/race.png) | ![card](docs/screenshots/card.png) |
| **Token page** | **Survival study** |
| ![token](docs/screenshots/token.png) | ![study](docs/screenshots/study.png) |
| **Graduation calls (devnet)** | **Mobile race** |
| ![calls](docs/screenshots/calls.png) | ![mobile](docs/screenshots/mobile.png) |

## What it does

- **Race (`/`)**: each lane is a live pump.fun bonding curve. A gold **coin buddy** (our own SVG sprite, with the token's creator-uploaded logo on its face) runs from 0% to the checkered **100% GRADUATED** line at the true on-chain curve fill. It sprints faster when the curve fills faster, and dives across the line with confetti on graduation. Lanes = the 12 curves with the shortest ETA.
- **Just graduated**: every pump.fun graduation with a **PUMPED / DUMPED** stamp from CoinGecko post-graduation candles ("pending" until 1h has passed), plus a measured *"Helius saw it X s before CoinGecko"*.
- **Token card**: curve %, age, buyers, safety badges (mint/freeze authority, dev buy, sniper share, top holder, fill speed, Mayhem mode) and a transparent **Likely PUMP / Likely DUMP** score; the formula is on `/docs#score`.
- **Token page (`/t/[mint]`)**: TradingView lightweight-chart from CoinGecko OHLCV REST plus live CoinGecko 1s candles (G3) and a trade tape (G2), streamed only while someone is viewing. Markers for launch, graduation and dev sells. Post-graduation returns vs cohort medians. "Call it" on devnet.
- **Survival study (`/study`)**: survival curve, 1h-return distribution, and slices by time-to-graduate, sniper share, dev buy, curve buyers and Mayhem mode, from live graduations plus an on-chain-verified backfill. OG share cards for the study and for every token.
- **Graduation calls (`/calls`)**: signed-in wallets call PUMPED / DUMPED / GRADUATES ≤30M on a curve token. The call is a PDA in our **devnet Anchor program**: the user signs and pays, and the POD attest authority co-signs the CoinGecko entry price. The worker grades calls with the same rule and writes `resolve_call` on-chain. Leaderboard plus per-wallet pages with Explorer links.

## The rule (used everywhere)

> Entry **p0** = open of the first 1-minute CoinGecko candle of the post-graduation pool. A graduate is **PUMPED** if the CoinGecko close **1 hour after graduation** is above p0, otherwise **DUMPED**. No candles means pending / no data.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    CGWS["CoinGecko WebSocket<br/>G4 new tokens + graduations<br/>G5 pool stats (lanes)<br/>G2 trades / G3 1s OHLCV (viewed tokens)"]
    CGR["CoinGecko REST<br/>pool OHLCV · pools/multi · megafilter · token_price · /key"]
    HEL["Helius (Solana mainnet, read-only)<br/>accountSubscribe curves · logsSubscribe migrations<br/>DAS getAssetBatch · RPC · Enhanced WS"]
  end
  W["POD worker (Node 24)<br/>race state · velocity/ETA · graduation race<br/>enrichment · survival study · call grader<br/>credit kill-switch · /health"]
  DB[("Supabase Postgres + Realtime<br/>pod_* tables, RLS read-only<br/>writes via secret-checked RPC")]
  WEB["Next.js on Vercel<br/>race · token · study · calls · docs · OG"]
  P["Solana devnet program<br/>make_call / resolve_call"]
  U(("Browser + wallet"))
  CGWS --> W
  CGR --> W
  HEL --> W
  W -->|pod_ingest RPC| DB
  DB -->|Realtime + reads| WEB
  WEB -->|pod_watch heartbeat| DB
  DB -->|watched pools| W
  WEB --> U
  U -->|signs make_call| P
  W -->|resolve_call| P
  P -->|getProgramAccounts| W
```

## How the CoinGecko API is used

| Endpoint / channel | Used for | Budget design |
|---|---|---|
| WS `OnchainNewToken` (G4), solana, `launchpad_new` + `launchpad_graduated` | race universe (~1 launch/s), graduation timestamps for the CoinGecko-vs-Helius lag | one subscription, always on (~7k credits/day) |
| WS `OnchainPoolStats` (G5) | buyers vs sellers (5m) for the ≤12 race lanes, score input | capped to 12 pools; dropped at 80% of the daily cap |
| WS `OnchainTrade` (G2) | trade tape, dev-sell markers, trade latency vs Helius | **only** pools someone is viewing (≤5, 90s TTL) |
| WS `OnchainOHLCV` (G3, 1s) | live chart candles | same on-demand rule |
| REST `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | chart history; study returns at +5m/+1h/+6h/+24h | cached in Supabase (30s); 3 calls per graduation |
| REST `/onchain/networks/solana/pools/multi/{addrs}` | 24h buyers on lane curves, liquidity at graduation / +24h, token creation time (backfill) | 30 pools per credit |
| REST `/onchain/pools/megafilter` (dexes=pumpswap) | study backfill (PumpSwap pools 25h–7d old) | ≤30k credits total; used ~5k |
| REST `/onchain/networks/solana/tokens/{mint}/pools` | post-graduation pool when G4 had none | rare |
| REST `/onchain/simple/networks/solana/token_price/{mint}`, `/simple/price` | call entry price, SOL/USD | cached 15s / 5 min |
| REST `/key` | hourly credit check | 24/day |

The worker counts every WS message (0.1 credit) and REST call (1 credit), writes daily totals to `pod_usage` (the web server's cached REST calls count too), and exposes them on `/api/health` and `/docs#budget`. **Kill-switch** `CG_DAILY_CREDIT_CAP` (default 25,000): at 80% G5 is dropped; at 100% G5/G2/G3 are dropped and REST serves cache only. G4 always stays.

## How Solana is used

- **Helius, mainnet read-only**:
  - `accountSubscribe` on up to 150 pump.fun bonding-curve accounts gives the true curve %, SOL raised, price, velocity, ETA and the `complete` flag.
  - `getMultipleAccounts` sweeps fresh launches and reads mint/freeze authority.
  - `logsSubscribe` on the pump.fun migration authority catches every graduation.
  - DAS `getAssetBatch` fetches the creator logo, name and symbol.
  - `getSignaturesForAddress` + `getTransaction` over the first slots give dev buy and sniper share.
  - `getTokenLargestAccounts` gives the top holder.
  - Enhanced WS `transactionSubscribe` on viewed pools gives chain-side timestamps for the trade latency race.
- **Devnet program** [`Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt`](https://explorer.solana.com/address/Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt?cluster=devnet) (Anchor 0.32, `programs/pod`):
  - `init_config`: attest authority `4pHAz6tGw69xFHGKyQETkdBEBMaUKDymUeDafj4EJybq`, config PDA [`FMyYstKW…`](https://explorer.solana.com/address/FMyYstKWkZwVgvRoNVTvWYdHXtf4ziKmCkF4zcKFwYw1?cluster=devnet).
  - `make_call(mint, kind, horizon_s, entry_price_e12, progress_bps, attested_at)`: the user signs and pays; the attest authority co-signs; attestations older than 120s are rejected. Creates Call PDA `["call", caller, mint, kind]`.
  - `resolve_call(status, exit_price_e12, ret_bps)`: attest authority only; written by the worker's grader.
- **Wallet sign-in**: Wallet Standard (Phantom/Solflare/Backpack) signs a nonce message, which is verified with tweetnacl and stored in an httpOnly HMAC cookie. No transaction.

## Methodology (short; full version on `/docs`)

- **Curve %** = 1 − realTokenReserves / 793.1M. Verified live: `virtualToken − realToken` is a constant 279.9M on every curve. Byte 81 of the curve flags pump.fun **Mayhem mode** (2B supply; 1B agent allocation excluded from sniper and holder stats).
- **Velocity** = least-squares slope of curve % over the last 120s; **ETA** = (100 − %) / velocity.
- **Snipers** = non-creator wallets receiving tokens in the creation slot and the next slot; **dev buy** = the creator's tokens in those slots.
- **Study**:
  - Live graduations are checked at +6m (liquidity), +62m (p0, +5m, +1h, peak, drawdown, verdict), +6h and +24h.
  - Backfill covers PumpSwap pools from the CoinGecko megafilter (25h–7d old). A pool is kept only if the pump.fun curve PDA for its base mint is `complete` on-chain.
  - Sanity check: the cohort's median p0 matches the theoretical final curve price.
- **Likely score**: start at 50, then add or subtract fixed points for speed, buy/sell flow, snipers, dev buy, top holder and authorities. Thresholds are in `packages/shared/src/rules.ts`.

## Repo layout

```
apps/web          Next.js 16 (App Router, Tailwind 4) — UI, API routes, OG images
apps/worker       Node 24 TypeScript worker (runs .ts directly) + Dockerfile
packages/shared   curve math, PUMPED rule, call grading, score, budget, devnet program client (+ tests)
programs/pod      Anchor program (devnet) + IDL
supabase/migrations  schema, RPCs, RLS, realtime publication
deploy/, render.yaml worker hosting
```

## Setup

Requirements: Node 24, npm 11; for the program, Anchor 0.32.1 + Solana CLI.

```bash
npm install
cp .env.example apps/web/.env.local        # fill values (web)
cp .env.example apps/worker/.env           # fill values (worker) and export them
npm test                                   # shared + worker unit tests
npm run typecheck
```

**Supabase**: run `supabase/migrations/0001_pod_schema.sql` and `0002_tokens_extra.sql` in the SQL editor. They create the `pod_*` tables, RLS (anon read-only), the `pod_ingest` / `pod_usage_add` / `pod_prune` RPCs (checked by `private.gr_check(secret)`, which you create to compare against your ingest secret) and the realtime publication.

**Worker**: `cd apps/worker && node src/index.ts` (or `docker build -f apps/worker/Dockerfile -t pod-worker .`). Health: `GET :8787/health`. Run exactly one worker.

**Web**: `npm run web:dev` (or deploy `apps/web` to Vercel with root directory `apps/web`).

**Program**: `cd programs/pod && anchor build && solana program deploy target/deploy/pod.so --url devnet`, then `node apps/worker/src/init-config.ts` with `ATTEST_KEYPAIR_PATH` set.

## Hosting the worker

The worker needs long-lived outbound sockets, which Vercel functions can't hold.

- **Recommended: Northflank Sandbox.** Free, 2 always-on services, no sleeping, up to $20/mo of resources; a card is required at signup (anti-abuse). Steps are in `deploy/northflank.md`.
- **Fallback: Render free** (`render.yaml`). It spins down after 15 min without inbound traffic, so it needs the optional pg_cron ping in `supabase/migrations/9001_keepalive_optional.sql`, which uses about 744 of the 750 free hours per month.

Comparison and sources: `/docs#hosting`.

## Limits

- pump.fun only for the race. Meteora DBC launches are seen on G4 but not raced yet.
- 150 push-tracked curves at a time.
- Backfill rows have no dev/sniper/buyer data.
- The score is a heuristic, not advice. Calls are devnet only, with no money at stake.

---
Data by [CoinGecko API](https://www.coingecko.com/en/api) · Solana data via Helius · not financial advice.

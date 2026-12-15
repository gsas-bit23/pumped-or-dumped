# POD — Pumped or Dumped

**Before you ape a pump.fun coin, watch the race and see how graduates usually end up.**

**Live app:** [https://pumped-or-dumped.vercel.app](https://pumped-or-dumped.vercel.app)

POD is a free web app for people new to memecoins. New pump.fun coins are runners on a live race track that shows the ones closest to finishing. A runner's spot on the track shows how close it is to "graduating" (filling its bonding curve). Once a coin graduates, POD waits one hour and stamps it **PUMPED** or **DUMPED**. Thousands of those stamps add up to an honest answer to the question every newbie has: *"what usually happens after this?"*

Superteam *Long Tail* hackathon (CoinGecko API × Solana) · **Consumer Apps** track.
Everything in this repository was built during the hackathon: the first commit is dated **Dec 12 2026, 22:34 UTC** (`git log --reverse`).

| Live race (home) | Coin page |
|---|---|
| ![race](docs/screenshots/race.png) | ![token](docs/screenshots/token.png) |
| **Results: how graduates end up** | **Phone** |
| ![study](docs/screenshots/study.png) | ![mobile](docs/screenshots/mobile.png) |

## How to use POD

1. **Watch the race.** Open the home page. Each runner is a brand-new pump.fun coin. The further right, the closer it is to graduating. ▲ or ▼ on its name tag is our quick read.
2. **Tap a runner** (or paste the address or link of a pump.fun coin POD has seen into the box at the top). While a coin is racing you get a plain-words safety check: can the creator still mint more coins or freeze yours, how much did the creator and launch bots buy, how fast is it filling.
3. **Open the coin page** for the live price chart and trades. Once a coin has graduated, the page shows its PUMPED / DUMPED stamp and how it moved after 5 minutes, 1 hour, 6 hours and 24 hours.
4. **Check Results** (`/study`) before you buy: what share of graduates were up one hour later, and whether things like graduating fast or heavy bot buying change the odds.
5. **Practice a call (optional, free).** Sign in with a Solana wallet (just a signature), grab free devnet SOL from [faucet.solana.com](https://faucet.solana.com), and call PUMPED, DUMPED or FAST FINISH on a coin that is still racing. Calls live on Solana **devnet**: no real money, ever. The leaderboard is on `/calls`.

Nothing here is financial advice. Most coins never graduate, and most graduates fall.

## What's in the app

| Page | What you see |
|---|---|
| `/` | Hero with a mini race and real recent results, the live race (top 8 lanes, Supabase Realtime), "Just graduated" and "Latest results" columns, and a scroll-driven wall of real recent stamps with the overall PUMPED share. |
| `/t/[mint]` | Race status, safety check and our quick read (a transparent points score) while the coin is racing, a CoinGecko price chart with live 1-second candles and a live trade list (streamed only while someone is viewing), after-graduation returns vs a typical graduate, and the devnet call panel. |
| `/study` | "How graduates end up": PUMPED vs DUMPED split, survival curve, spread of 1-hour returns, "does anything make a difference?" slices, the latest judged coins, and an honest backtest of the quick read (it uses only the three signals stored at graduation: launch bots, creator buy, biggest holder). |
| `/calls`, `/calls/[wallet]` | Devnet call leaderboard and each wallet's calls, with Solana Explorer links for every on-chain call and grade. |
| `/docs` | Short user guide: how to use POD step by step, what the stamps, safety checks and quick read mean, how practice calls and Results work, data sources in plain words, limits. Developer details live in [`docs/TECHNICAL.md`](docs/TECHNICAL.md). |

Also: a share card (Open Graph image) for every page and coin, `robots.txt`, `sitemap.xml`, and themed 404, error and loading screens. Motion uses GSAP + ScrollTrigger, Lenis and motion, all lazy-loaded. Anyone with *reduce motion* switched on gets a static page.

## The rule (used everywhere)

> Entry **p0** = open of the first 1-minute CoinGecko candle of the coin's new market after graduating. A graduate is **PUMPED** if the CoinGecko close **1 hour after graduation** is above p0, otherwise **DUMPED**. The stamp shows "1H PENDING" until the hour is judged (about 62 minutes after graduating), and "NO DATA" if CoinGecko never had candles for the coin.

## How CoinGecko API is used

CoinGecko is the core data source: it finds new launches and graduations, and supplies the prices, candles and trades POD shows. Every screen with data carries a "Data by Coingecko API" link to [coingecko.com/en/api](https://www.coingecko.com/en/api).

| Endpoint / channel | Used for | Budget design |
|---|---|---|
| WS `OnchainNewToken` (G4), solana, `launchpad_new` + `launchpad_graduated` | the race's runners (hundreds to about 2,000 Solana launches an hour; only pump.fun ones race) and graduations | one subscription, always on |
| WS `OnchainPoolStats` (G5) | buyers vs sellers (5m) for the race lanes, an input to the quick read | capped to 12 pools; dropped at 80% of the daily cap |
| WS `OnchainTrade` (G2) | live trade list, creator-sold markers | **only** coins someone is viewing (≤5, 90s TTL) |
| WS `OnchainOHLCV` (G3, 1s) | live chart candles | same on-demand rule |
| REST `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | chart history; returns at +5m/+1h/+6h/+24h for every graduate | chart history cached in Supabase (30s); 4 calls per graduation |
| REST `/onchain/networks/solana/pools/multi/{addrs}` | 24h buyers on race coins, liquidity a few minutes after graduation and at +24h, creation time (backfill) | 30 pools per call |
| REST `/onchain/pools/megafilter` (dexes=pumpswap) | one-off study backfill (PumpSwap pools 25h–7d old when it ran on Dec 12; graduations from Dec 5–11) | ≤30k credits total |
| REST `/onchain/networks/solana/tokens/{mint}/pools` | a graduate's new market when G4 had none | rare |
| REST `/onchain/simple/networks/solana/token_price/{mint}`, `/simple/price` | call entry price (fallback for brand-new coins: curve price × CoinGecko SOL/USD) | cached 15s / 2 min on the web server; the worker refreshes SOL/USD every 5 min |
| REST `/key` | hourly credit check | ~24/day |

The worker counts every WS message (0.1 credit) and REST call (1 credit). It writes daily totals to `pod_usage` (the web server's cached REST calls count too) and exposes them on `/api/health` (details: [credit budget](docs/TECHNICAL.md#coingecko-credit-budget)). The **kill-switch** `CG_DAILY_CREDIT_CAP` (default 25,000) drops G5 at 80%. At 100% it drops G5/G2/G3 and REST serves cache only, except the worker's small SOL/USD and `/key` checks. G4 always stays on.

## How Solana is used

- **Helius, mainnet, read-only:**
  - `accountSubscribe` on up to 150 pump.fun bonding-curve accounts. This gives the true curve %, amount raised, price, speed, finish ETA and the `complete` flag. POD also decodes the curve's quote mint, so a coin priced in WBTC or USDC shows "Raised so far" in that token, not as fake SOL.
  - `getMultipleAccounts` sweeps fresh launches and reads mint/freeze authority.
  - `logsSubscribe` on the pump.fun migration authority (plus `getTransaction`) catches graduations, next to the curve's `complete` flag.
  - DAS `getAssetBatch` gives the coin's logo, name and symbol.
  - `getSignaturesForAddress` + `getTransaction` over the first slots give the creator buy and launch-bot share.
  - `getTokenLargestAccounts` gives the biggest holder. It excludes accounts owned by the bonding curve itself.
  - Enhanced WebSocket `transactionSubscribe` (signatures only) on the coins someone is viewing, for stream monitoring.
- **Devnet program** [`Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt`](https://explorer.solana.com/address/Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt?cluster=devnet) (Anchor 0.32, `programs/pod`):
  - `init_config`: attest authority `4pHAz6tGw69xFHGKyQETkdBEBMaUKDymUeDafj4EJybq`, config PDA [`FMyYstKW…`](https://explorer.solana.com/address/FMyYstKWkZwVgvRoNVTvWYdHXtf4ziKmCkF4zcKFwYw1?cluster=devnet).
  - `make_call(mint, kind, horizon_s, entry_price_e12, progress_bps, attested_at)`: the user signs and pays devnet SOL, and the POD attest authority co-signs the CoinGecko entry price. Attestations older than 120s are rejected. It creates Call PDA `["call", caller, mint, kind]`.
  - `resolve_call(status, exit_price_e12, ret_bps)`: attest authority only; the worker's grader writes it using the same PUMPED rule.
- **Wallet sign-in:** Wallet Standard (Phantom/Solflare/Backpack…) signs a nonce message. The server verifies it with tweetnacl and keeps the session in an httpOnly HMAC cookie. No transaction, no spending.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    CGWS["CoinGecko WebSocket<br/>G4 new tokens + graduations<br/>G5 pool stats (lanes)<br/>G2 trades / G3 1s OHLCV (viewed coins)"]
    CGR["CoinGecko REST<br/>pool OHLCV · pools/multi · megafilter · token_price · /key"]
    HEL["Helius (Solana mainnet, read-only)<br/>accountSubscribe curves · logsSubscribe migrations<br/>DAS · RPC · Enhanced WS"]
  end
  W["POD worker (Node 24)<br/>race state · speed/ETA · graduations<br/>safety checks · study · call grader<br/>credit kill-switch · /health"]
  DB[("Supabase Postgres + Realtime<br/>pod_* tables, RLS read-only<br/>writes via secret-checked RPC")]
  WEB["Next.js on Vercel<br/>race · coin · results · calls · guide · OG"]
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

## Method notes (full version in [`docs/TECHNICAL.md`](docs/TECHNICAL.md))

- **Curve %** = 1 − realTokenReserves / 793.1M. Byte 81 of the curve flags pump.fun **Mayhem mode** (2B supply; the 1B agent allocation is excluded from bot and holder stats). Bytes 83–115 hold the quote mint (all zeros = SOL).
- **Speed** = least-squares slope of curve % over the last 120s. **Finish in** = (100 − %) / speed.
- **Launch bots** = non-creator wallets that received coins in the creation slot and the next slot. **Creator buy** = the creator's coins in those slots.
- **Study:** live graduations are checked at +6m (liquidity, first p0 and +5m), +62m (p0, +5m, +1h, peak, drawdown, stamp), +6h and +24h. The one-off backfill took PumpSwap pools from the CoinGecko megafilter and kept a pool only if the pump.fun curve for its coin was `complete` on-chain. About 7% of graduates show >+1000% at one hour; these were checked against the canonical pool and are real, so medians are used everywhere.
- **Our quick read:** start at 50 and add or subtract fixed points for speed, buy/sell flow, launch bots, creator buy, biggest holder and authorities. Above 50 means leaning PUMP. Thresholds are in `packages/shared/src/rules.ts`, and the honest backtest is on `/study#quick-read`.

## Safety and limits

- Every API route that reaches CoinGecko, Solana or Supabase writes is rate-limited per IP: chart history 30/min, watch 12/min, call prepare 8/min, call confirm 12/min, sign-in nonce 20/min, sign-in verify 12/min, health 30/min. The session check (60/min), sign-out (20/min) and image proxy (400/min) are limited too. The limiter lives in each server instance's memory, so it is a brake on abuse, not an exact global quota. Inputs (mints, PDAs, signatures) are validated before any network call.
- API keys (CoinGecko, Helius) and secrets are server-side only. The browser only gets the Supabase anon key, and Row-Level Security makes it read-only.
- The race covers pump.fun only; Meteora DBC launches are seen but not raced. Up to 150 curves are push-tracked at a time.
- POD only knows coins it has seen. A coin still under 3% after 5 minutes, or with no movement for 45 minutes, can be dropped from the race.
- All live data comes from one worker. While it is offline the race pauses and graduations in that window are missed; the Results page counts what POD saw, not every pump.fun graduation.
- Backfill rows have no creator, bot or buyer data.
- The quick read is a heuristic, not advice. Calls are devnet only, with nothing of value at stake.

## Repo layout

```
apps/web          Next.js 16 (App Router, Tailwind 4): UI, API routes, OG images
apps/worker       Node 24 TypeScript worker (runs .ts directly) + Dockerfile
packages/shared   curve math, PUMPED rule, call grading, quick read, budget, devnet program client (+ tests)
programs/pod      Anchor program (devnet) + IDL
supabase/migrations  schema, RPCs, RLS, realtime publication
deploy/, render.yaml worker hosting
```

## Run it yourself

Requirements: Node 24 and npm 11. For the program you also need Anchor 0.32.1 and the Solana CLI.

```bash
npm install
cp .env.example apps/web/.env.local        # fill the web values
cp .env.example apps/worker/.env           # fill the worker values and export them
npm test                                   # shared, worker + web unit tests
npm run typecheck                          # worker + shared; the web app is type-checked by its build
npm run build                              # web production build
```

- **Supabase:** run `supabase/migrations/0001_pod_schema.sql`, `0002_tokens_extra.sql`, `0003_sniper_wallets.sql` and `0004_curve_quote.sql` in order. They create the `pod_*` tables, RLS (anon read-only), the `pod_ingest` / `pod_usage_add` / `pod_prune` RPCs (checked by `private.gr_check(secret)`, which you create to compare against your ingest secret) and the realtime publication.
- **Worker:** `cd apps/worker && node src/index.ts` (or `docker build -f apps/worker/Dockerfile -t pod-worker .`). Health check: `GET :8787/health`. Run exactly one worker.
- **Web:** `npm run web:dev`, or deploy `apps/web` to Vercel with root directory `apps/web`.
- **Program:** `cd programs/pod && anchor build && solana program deploy target/deploy/pod.so --url devnet`, then `node apps/worker/src/init-config.ts` with `ATTEST_KEYPAIR_PATH` set.

The worker needs long-lived outbound sockets, which Vercel functions can't hold. Free hosting options are compared in [`docs/TECHNICAL.md`](docs/TECHNICAL.md#hosting-the-worker). Northflank steps are in `deploy/northflank.md`, and Render is in `render.yaml` with the optional keep-alive `supabase/migrations/9001_keepalive_optional.sql`.

## License

[MIT](LICENSE) © gsas-bit23

---
Data by [CoinGecko API](https://www.coingecko.com/en/api) · Solana data via Helius · not financial advice.

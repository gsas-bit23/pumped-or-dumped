# POD: technical notes

This page has the developer details that used to be on the site's `/docs` page. The site's guide (`/docs`) is now for users only. For an overview, see the [README](../README.md): how CoinGecko API and Solana are used, the architecture diagram, repo layout, and how to run it yourself.

- [Data flow](#data-flow)
- [Data sources (every endpoint)](#data-sources-every-endpoint)
- [Race math](#race-math)
- [The PUMPED / DUMPED rule](#the-pumped--dumped-rule)
- [Quick read points](#quick-read-points)
- [Study method](#study-method)
- [Practice calls (devnet program)](#practice-calls-devnet-program)
- [CoinGecko credit budget](#coingecko-credit-budget)
- [Technical limits](#technical-limits)
- [Hosting the worker](#hosting-the-worker)

## Data flow

```
CoinGecko WebSocket            Helius (Solana mainnet, read-only)
G4 new tokens + graduations    accountSubscribe curves · logsSubscribe migrations
G5 pool stats · G2 trades      DAS · RPC · Enhanced WS
G3 1s candles (on demand)
              ▼ one long-running worker (Node 24, plain ws + fetch) ▼
POD worker: race state · speed/ETA · graduations · enrichment ·
            survival study · call grader · credit kill-switch · /health
              ▼ secret-checked RPC (pod_ingest) ▼
Supabase Postgres + Realtime: pod_radar frame (2s) · pod_tokens · pod_graduations ·
            pod_trades · pod_candles · pod_calls · pod_usage · pod_kv
              ▼ Realtime (anon, read-only RLS) + server reads ▼
Next.js on Vercel (race · coin · results · calls · guide · OG)    Solana devnet program (make_call / resolve_call)
```

Viewing a coin page upserts `pod_watch` (TTL 90s, heartbeat 30s). The worker streams CoinGecko G2/G3 for at most 5 watched pools and drops them when the TTL lapses. The race UI subscribes to one row (`pod_radar`) that the worker rewrites every 2s, so race traffic stays around 0.5 msg/s per viewer. The frame carries 12 lanes; the home page shows the first 8.

## Data sources (every endpoint)

| Source | What | Powers |
|---|---|---|
| CoinGecko WS `OnchainNewToken` (G4) | solana · `launchpad_new` + `launchpad_graduated` | race universe (Solana launchpad launches, hundreds to about 2,000 an hour; only pump.fun ones race) · graduation events |
| CoinGecko WS `OnchainPoolStats` (G5) | curve pools of the ≤12 race lanes | buyers vs sellers (5m) · quick-read input |
| CoinGecko WS `OnchainTrade` (G2) | watched pools only (≤5) | trade tape · creator-sold + launch-bot markers |
| CoinGecko WS `OnchainOHLCV` (G3, 1s) | watched pools only (≤5) | live chart candles |
| CoinGecko REST `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | 1m / 5m / 15m candles | chart history · study returns at +5m/+1h/+6h/+24h |
| CoinGecko REST `/onchain/networks/solana/pools/multi/{addrs}` | ≤30 pools per call | 24h buyers on curve pools · liquidity at graduation / +24h · creation time (backfill) |
| CoinGecko REST `/onchain/pools/megafilter` | `dexes=pumpswap`, one query per pool-age hour | one-off study backfill (PumpSwap pools 25h–7d old at run time) |
| CoinGecko REST `/onchain/networks/solana/tokens/{mint}/pools` | token pools | post-graduation pool when G4 had none |
| CoinGecko REST `/onchain/simple/networks/solana/token_price`, `/simple/price`, `/key` | prices · usage | call entry price · SOL/USD · credit monitoring |
| Helius `accountSubscribe` | ≤150 curve accounts | true curve %, amount raised, price, speed, ETA, `complete` flag |
| Helius `getMultipleAccounts` | 100 per call sweep | candidate curves (fresh launches), mint/freeze authority, backfill verification |
| Helius `logsSubscribe` (mentions the pump.fun migration authority) + `getTransaction` | migration txs | graduation detection for pump.fun coins, tracked or not |
| Helius DAS `getAssetBatch` | ≤100 ids per call | coin logo (coin-buddy face), name, symbol |
| Helius `getSignaturesForAddress` + `getTransaction` | first slots of a curve | creator buy %, launch-bot share |
| Helius `getTokenLargestAccounts` | lanes only | biggest holder % |
| Helius `getAccountInfo` | quote mints not in the built-in list | decimals for "Raised so far" |
| Helius Enhanced WS `transactionSubscribe` | watched pools only (≤5), signatures only | stream monitoring |

## Race math

- **Curve %** = 1 − realTokenReserves / 793,100,000 (6 decimals), read from the pump.fun bonding-curve account (u64 LE: virtualToken@8, virtualSol@16, realToken@24, realSol@32, supply@40, complete@48, creator@49, mayhem@81, quote mint@83..115 in the current 206-byte layout). `virtualToken − realToken` is a constant 279.9M on every curve (verified live).
- **Raised so far** = realQuoteReserves in the curve's own quote asset. Most curves are quoted in SOL, but pump.fun curves can also be quoted in other tokens (WETH, WBTC, USDC, xStocks, other memecoins). POD reads the quote mint, uses its decimals and labels the amount with its symbol; it never shows those amounts as SOL. A real zero (e.g. Mayhem launches) reads "none yet". **Price** = virtualQuote / virtualToken (shown as SOL only for SOL curves).
- **Speed** (%/min) = least-squares slope of curve % over the last 120s (needs ≥8s of samples). A "still here" sample every 5s lets it decay to 0 when trading stops. **Finish in** = (100 − %) / speed.
- **Lanes**: the 12 curves with the smallest ETA (moving in the last 10 min), then the rest by curve %. Every G4 launch is swept for 5 min; pump.fun coins that pass 3% or rank in the top 150 are stored, and the top 150 get push updates. Coins still under 3% after 5 min (and not in the top 150) are dropped, and so are coins with no movement for 45 min; dropped coins show as "Stalled" and are deleted after about 12 hours.
- **Creator buy** = coins the creator received in the creation slot and the next slot, % of supply. **Launch bots** = coins other wallets received in those two slots (~0.8s). pump.fun **Mayhem mode** mints 1B extra coins to an agent at creation; that allocation is excluded from launch bots and biggest holder.
- **Biggest holder** = largest token account, excluding accounts owned by the curve itself (and the Mayhem agent), % of supply. (Dec 14 2026 fix: values computed before that were the curve's own account and were cleared.)
- **Graduation** is recorded from any of: (a) the curve `complete` flag via accountSubscribe, (b) a migration tx via logsSubscribe, (c) CoinGecko G4 `launchpad_graduated`. CoinGecko then supplies the new pool's prices and candles, which decide the verdict.

## The PUMPED / DUMPED rule

Entry price **p0** = open of the first 1-minute CoinGecko candle of the post-graduation pool at or after the graduation minute. A graduate is **PUMPED** if the CoinGecko close **1 hour after graduation** is above p0 (return > 0); otherwise **DUMPED**. The entry candle must start within 15 min of graduating. Until the +62 min check the stamp reads "1H PENDING" ("WAIT" in small lists); if CoinGecko still has no pool or candles after 4 tries it reads "NO DATA". The same rule grades devnet calls and every stamp in the UI (`packages/shared`).

Why 1 hour: it matures fast enough for a live cohort and is after the first-minutes chaos. +5m, +6h and +24h are reported alongside. Sanity check: the median p0 of the cohort matches the theoretical final pump.fun curve price (115 SOL / 279.9M tokens × SOL/USD).

## Quick read points

A transparent points check, not a prediction model. Start at 50, add points for each signal that has data, clamp 0–100. Score > 50 → ▲ leaning PUMP, else ▼ leaning DUMP. Code: `packages/shared/src/rules.ts`. The honest backtest is on `/study#quick-read`; it can only use the three signals stored at graduation (launch bots, creator buy, biggest holder), not speed, buyer flow or authorities.

| Signal | Points |
|---|---|
| Fill speed | ≥5%/min +15 · ≥2 +8 · ≥0.5 0 · else −10 |
| Buyers vs sellers 5m (G5) | buyer share ≥60% +10 · ≤40% −10 |
| Launch-bot share | ≥20% −15 · ≥10% −8 · <3% +5 |
| Creator buy | ≥10% −10 · ≥5% −5 |
| Biggest holder | ≥10% −10 · ≥5% −5 · else +3 |
| Mint / freeze authority | active −25 each |

Safety badges use the same cut-offs (green / yellow / red); for speed, green is ≥2%/min, yellow ≥0.5, red below that.

## Study method

- **Live cohort**: every pump.fun graduation the worker sees. At +6 min: pool liquidity + curve-pool 24h buyers (pools/multi) and a first p0 / +5m read. At +62 min: 1m OHLCV → p0, +5m, +1h, peak, max drawdown, verdict. At +6h: 5m OHLCV → +6h. At +24h: 15m OHLCV → +24h, 24h peak/drawdown, liquidity retained.
- **Backfill** (run once, Dec 12 2026; covers graduations from Dec 5–11): PumpSwap pools created 25h–7 days earlier from the CoinGecko megafilter (one query per pool-age hour, `reserve_in_usd_min=100` to skip spam pools), kept only if the base mint's pump.fun curve PDA exists on-chain and is `complete`. Graduation time = pool creation; creation time = curve pool creation (CoinGecko). Returns from two OHLCV calls. Budget ≤30k credits.
- **Returns** use the last candle that closed at or before the horizon (no candle = no trade = unchanged). Max drawdown = min low / p0 − 1.
- **Bias notes**: the live cohort has gaps for the hours the worker was offline, and a graduation found by the first sweep after a gap is timed from when it was found; backfill rows lack creator/launch-bot/buyer data (shown as no data); the $100 reserve floor can drop fully drained pools; slices with small n are noisy.
- **Outliers**: about 7% of graduates show 1-hour moves above +1,000%. Most (almost 9 in 10) are "instant" graduations where the creator bought the whole curve in one go; the jump happens in the first minute on the canonical PumpSwap pool (`PDA(["pool", 0, pool-authority(mint), mint, WSOL])`). They are real CoinGecko prices, but a normal buyer could rarely catch that first print, so POD reports medians and shares, not averages.

## Practice calls (devnet program)

- Program [`Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt`](https://explorer.solana.com/address/Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt?cluster=devnet) · config [`FMyYstKWkZwVgvRoNVTvWYdHXtf4ziKmCkF4zcKFwYw1`](https://explorer.solana.com/address/FMyYstKWkZwVgvRoNVTvWYdHXtf4ziKmCkF4zcKFwYw1?cluster=devnet) · attest authority `4pHAz6tGw69xFHGKyQETkdBEBMaUKDymUeDafj4EJybq`.
- Sign-in = sign a nonce message (tweetnacl verify, HMAC nonce, httpOnly cookie). No transaction.
- Calling: the server builds `make_call`, attests the CoinGecko entry price and the Helius curve % and co-signs as attest authority (the attestation must be <120s old on-chain). The user's wallet signs and pays the devnet fee + rent for the Call PDA `["call", caller, mint, kind]`.
- Kinds: **PUMPED** wins if the coin graduates within 24h and is PUMPED by the rule; **DUMPED** wins if it does not graduate within 24h or is DUMPED; **FAST FINISH** wins if it graduates within 30 min. Calls on coins that had already graduated, or whose graduation POD missed, are void.
- The worker mirrors program accounts (getProgramAccounts) into `pod_calls`, grades with the same code, and writes `resolve_call` (status, exit price, return bps) on-chain.
- The browser waits for devnet confirmation by polling signature statuses and re-sending the transaction (public devnet websockets are flaky).

## CoinGecko credit budget

- 1 credit per REST call, 0.1 per WebSocket message. The worker counts both, writes daily totals to `pod_usage` (the web server's cached REST calls count too), checks `/key` hourly, and exposes the totals on `/api/health`.
- One G4 subscription (roughly 0.5–0.7 msg/s), G5 capped to the 12 lanes, G2/G3 only for watched coins (≤5, TTL). REST responses cached in Supabase (chart history 30s).
- Kill-switch `CG_DAILY_CREDIT_CAP` (default 25,000/day): at 80% G5 is dropped; at 100% G5/G2/G3 are dropped and REST serves cache only, except the worker's SOL/USD (every 5 min) and `/key` (hourly) calls. G4 always stays on.

## Technical limits

- pump.fun only. Meteora DBC launches arrive on G4 but use per-config thresholds, so they are not raced yet. Other launchpads appear in graduation counts only.
- One worker holds every live stream. While it is offline the race pauses and launches and graduations in that window are missed.
- At most 150 curves get push updates; a stored quiet coin that suddenly pumps is caught by the sweep within 30s–2 min.
- Creator/launch-bot stats need the first slots of a curve's history; very busy curves (>5,000 txs before enrichment) show no data.
- API rate limits are per IP and per server instance (in memory): a brake on abuse, not an exact global quota.
- Brand-new coins have no CoinGecko price for a few minutes; the call entry price then falls back to curve price × CoinGecko SOL/USD.

## Hosting the worker

The worker needs long-lived outbound sockets, which Vercel functions can't hold.

- **Recommended: Northflank Sandbox**: 2 always-on services, no sleeping, up to $20/mo of resources, card required at signup ([pricing](https://northflank.com/pricing)). Uses `apps/worker/Dockerfile`; steps in [`deploy/northflank.md`](../deploy/northflank.md).
- **Render free web service**: spins down after 15 min without *inbound* traffic (outbound sockets don't count), 750 free instance-hours/month ([docs](https://render.com/docs/free)). Works with a pg_cron + pg_net ping every 10 min (≈744 h/month). `render.yaml` and `supabase/migrations/9001_keepalive_optional.sql` included.
- **Koyeb free instance**: scales to zero after 1h without traffic, cannot be disabled ([docs](https://www.koyeb.com/docs/run-and-scale/scale-to-zero)); needs a pinger too.
- **Cloudflare Durable Objects (free)**: 13,000 GB-s/day fits one 128 MB object 24/7, but outbound connections keep an object alive for max 15 min each ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)), and the worker would need a rewrite.
- **Railway free**: $1–5/month of usage, idle services sleep ([docs](https://docs.railway.com/pricing/free-plan)). Fly.io: check the current free plan on their pricing page.

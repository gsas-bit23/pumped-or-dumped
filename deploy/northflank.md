# Northflank (recommended worker host)

Sandbox plan (checked https://northflank.com/pricing on Dec 13 2026): free, 2 services + 2 jobs + 1 database, up to $20/mo of resources on Northflank Cloud, always on with no sleeping. **A valid payment method (card) is required at signup to prevent abuse**; staying within the $20/mo free resources means no charges.

1. Sign up at https://app.northflank.com (GitHub login) and create a project `pod` (region closest to US-East).
2. Add service → **Combined service** → repository `gsas-bit23/pumped-or-dumped`, branch `main`.
3. Build: **Dockerfile**, build context `/`, Dockerfile path `/apps/worker/Dockerfile`.
4. Resources: pick the smallest compute plan offered (the pricing page lists nf-compute-50, 0.5 vCPU / 1 GB, $12/mo, which fits inside the $20/mo Sandbox allowance; the worker uses ~150 MB RAM). Check the shown resource cost stays under $20/mo before deploying.
5. Ports: `8787` HTTP, public (gives a URL for `/health`).
6. Runtime variables (secret group): `COINGECKO_API_KEY`, `HELIUS_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `POD_INGEST_SECRET`, `ATTEST_SECRET_KEY` (devnet attest keypair JSON array), `CG_DAILY_CREDIT_CAP=25000`, `BACKFILL=0`
   (the backfill already ran from the box).
7. Deploy, open `https://<service-url>/health` → `"status":"ok"`.
8. Stop the box worker (`pm2 stop pod-worker`) once the hosted one is healthy: only ONE worker may hold the sockets.

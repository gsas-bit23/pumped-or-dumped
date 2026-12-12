# Northflank (recommended worker host)

Sandbox plan: 2 always-on services, no sleeping, no card (https://northflank.com/pricing).

1. Sign up at https://app.northflank.com (GitHub login) and create a project `pod` (region closest to US-East).
2. Add service → **Combined service** → repository `gsas-bit23/pumped-or-dumped`, branch `main`.
3. Build: **Dockerfile**, build context `/`, Dockerfile path `/apps/worker/Dockerfile`.
4. Resources: the smallest Sandbox plan (nf-compute-10) is enough (worker uses ~150 MB RAM).
5. Ports: `8787` HTTP, public (gives a URL for `/health`).
6. Runtime variables (secret group): `COINGECKO_API_KEY`, `HELIUS_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `POD_INGEST_SECRET`, `ATTEST_SECRET_KEY` (devnet attest keypair JSON array), `CG_DAILY_CREDIT_CAP=25000`, `BACKFILL=0`
   (the backfill already ran from the box).
7. Deploy, open `https://<service-url>/health` → `"status":"ok"`.
8. Stop the box worker (`pm2 stop pod-worker`) once the hosted one is healthy: only ONE worker may hold the sockets.

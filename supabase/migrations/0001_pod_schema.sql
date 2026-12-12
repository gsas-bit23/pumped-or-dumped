-- POD (Pumped or Dumped) schema. All tables prefixed pod_. Anon = read-only; writes only via
-- SECURITY DEFINER RPCs that check the ingest secret (private.gr_check).

-- Tokens currently / recently on a bonding curve (only candidates with real activity are stored).
create table if not exists public.pod_tokens (
  mint text primary key,
  launchpad text not null default 'pumpfun',
  curve text,
  name text,
  symbol text,
  image text,
  created_at timestamptz,
  seen_at timestamptz not null default now(),
  creator text,
  dev_buy_pct real,
  sniper_pct real,
  snipers int,
  mint_auth text,
  freeze_auth text,
  enriched boolean not null default false,
  progress real,
  sol_raised real,
  price_sol double precision,
  velocity real,
  eta_s int,
  status text not null default 'curve',
  tracked boolean not null default false,
  graduated_at timestamptz,
  grad_pool text,
  buys_m5 int,
  sells_m5 int,
  buyers_m5 int,
  sellers_m5 int,
  bvol_m5 real,
  svol_m5 real,
  stats_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists pod_tokens_status_idx on public.pod_tokens (status, updated_at desc);

-- Curve progress samples (pruned after 6h except graduated tokens).
create table if not exists public.pod_curve_ticks (
  mint text not null,
  t timestamptz not null,
  progress real not null,
  sol real,
  primary key (mint, t)
);
create index if not exists pod_curve_ticks_t_idx on public.pod_curve_ticks (t);

-- Every graduation the worker observed (live) or backfilled, plus post-graduation study metrics.
create table if not exists public.pod_graduations (
  mint text primary key,
  launchpad text not null default 'pumpfun',
  name text,
  symbol text,
  image text,
  curve text,
  pool text,
  created_at timestamptz,
  graduated_at timestamptz,
  helius_at timestamptz,
  helius_src text,
  cg_at timestamptz,
  cg_t timestamptz,
  lag_ms int,
  first_source text,
  ttg_s int,
  dev_buy_pct real,
  sniper_pct real,
  buyers_curve int,
  source text not null default 'live',
  p0 double precision,
  ret_5m real, ret_1h real, ret_6h real, ret_24h real,
  peak_1h real, peak_24h real,
  mdd_1h real, mdd_24h real,
  liq0 real, liq_24h real,
  verdict text,
  stage int not null default 0,
  next_check_at timestamptz,
  tries int not null default 0,
  note text,
  updated_at timestamptz not null default now()
);
create index if not exists pod_grad_time_idx on public.pod_graduations (graduated_at desc);
create index if not exists pod_grad_check_idx on public.pod_graduations (next_check_at) where stage < 3;

-- Measured latency samples (CoinGecko receive time minus Helius receive time, same clock).
create table if not exists public.pod_latency (
  id bigserial primary key,
  kind text not null,
  mint text,
  ref text,
  helius_at timestamptz,
  cg_at timestamptz,
  lag_ms int,
  created_at timestamptz not null default now()
);
create unique index if not exists pod_latency_ref_idx on public.pod_latency (kind, ref);

-- Daily CoinGecko / Helius usage written by the worker and the web server.
create table if not exists public.pod_usage (
  day date not null,
  src text not null,
  ws jsonb not null default '{}'::jsonb,
  rest int not null default 0,
  rest_by jsonb not null default '{}'::jsonb,
  helius jsonb not null default '{}'::jsonb,
  credits numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, src)
);

-- Tokens someone is viewing right now (web upserts with TTL; worker streams G2/G3 for them).
create table if not exists public.pod_watch (
  mint text primary key,
  pool text,
  expires_at timestamptz not null,
  requested_at timestamptz not null default now()
);

create table if not exists public.pod_trades (
  tx text not null,
  pool text not null,
  mint text not null,
  t timestamptz not null,
  side text not null,
  amount double precision,
  quote double precision,
  usd double precision,
  price_usd double precision,
  wallet text,
  rx_at timestamptz,
  primary key (tx, pool)
);
create index if not exists pod_trades_mint_t_idx on public.pod_trades (mint, t desc);

create table if not exists public.pod_candles (
  pool text not null,
  i text not null,
  t bigint not null,
  o double precision, h double precision, l double precision, c double precision, v double precision,
  updated_at timestamptz not null default now(),
  primary key (pool, i, t)
);

create table if not exists public.pod_ohlcv_cache (
  k text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);

-- Live radar frame (one row per board), rewritten every ~2s by the worker. The UI subscribes to it.
create table if not exists public.pod_radar (
  id text primary key,
  frame jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.pod_kv (
  k text primary key,
  v jsonb not null,
  updated_at timestamptz not null default now()
);

-- Mirror of on-chain graduation calls (devnet program is the source of truth).
create table if not exists public.pod_calls (
  pda text primary key,
  caller text not null,
  mint text not null,
  kind smallint not null,
  horizon_s int not null,
  created_at timestamptz not null,
  created_slot bigint,
  entry_price double precision,
  progress_bps int,
  status smallint not null default 0,
  resolved_at timestamptz,
  exit_price double precision,
  ret_bps int,
  tx_sig text,
  resolve_sig text,
  symbol text,
  updated_at timestamptz not null default now()
);
create index if not exists pod_calls_caller_idx on public.pod_calls (caller);
create index if not exists pod_calls_open_idx on public.pod_calls (status) where status = 0;

-- RLS: anon read-only.
do $$
declare t text;
begin
  foreach t in array array['pod_tokens','pod_curve_ticks','pod_graduations','pod_latency','pod_usage','pod_watch',
    'pod_trades','pod_candles','pod_ohlcv_cache','pod_radar','pod_kv','pod_calls'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;

-- Generic upsert: rows must share keys; only the given columns are written.
create or replace function public.pod_ingest(secret text, tbl text, rows jsonb, conflict text default null)
returns int
language plpgsql security definer set search_path = public as $$
declare
  cols text[];
  col_list text;
  upd text;
  n int;
begin
  perform private.gr_check(secret);
  if tbl not in ('pod_tokens','pod_curve_ticks','pod_graduations','pod_latency','pod_watch','pod_trades',
                 'pod_candles','pod_ohlcv_cache','pod_radar','pod_kv','pod_calls') then
    raise exception 'table not allowed';
  end if;
  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then
    return 0;
  end if;
  select array_agg(k order by k) into cols
  from (select distinct jsonb_object_keys(r) k from jsonb_array_elements(rows) r) s
  where exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = tbl and c.column_name = s.k);
  if cols is null then raise exception 'no valid columns'; end if;
  select string_agg(format('%I', c), ',') into col_list from unnest(cols) c;
  if conflict is null then
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)',
                   tbl, col_list, col_list, tbl) using rows;
  else
    if exists (select 1 from unnest(string_to_array(conflict, ',')) x
               where not exists (select 1 from information_schema.columns c
                                 where c.table_schema = 'public' and c.table_name = tbl and c.column_name = trim(x))) then
      raise exception 'bad conflict target';
    end if;
    select string_agg(format('%I = excluded.%I', c, c), ',') into upd
    from unnest(cols) c where c <> all (string_to_array(replace(conflict, ' ', ''), ','));
    if upd is null then
      execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do nothing',
                     tbl, col_list, col_list, tbl, conflict) using rows;
    else
      execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do update set %s',
                     tbl, col_list, col_list, tbl, conflict, upd) using rows;
    end if;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- Atomic usage increments (multiple writers: worker + web server).
create or replace function public.pod_jsonb_add(a jsonb, b jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, coalesce((a->>k)::numeric, 0) + coalesce((b->>k)::numeric, 0)), '{}'::jsonb)
  from (select jsonb_object_keys(coalesce(a, '{}'::jsonb)) k union select jsonb_object_keys(coalesce(b, '{}'::jsonb))) z
$$;

drop function if exists public.pod_usage_add(text, text, jsonb, int, jsonb, jsonb, numeric);
create or replace function public.pod_usage_add(secret text, p_src text, p_ws jsonb, p_rest int, p_rest_by jsonb, p_helius jsonb, p_credits numeric)
returns void
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'utc')::date;
begin
  perform private.gr_check(secret);
  insert into public.pod_usage as u (day, src, ws, rest, rest_by, helius, credits, updated_at)
  values (d, p_src, coalesce(p_ws, '{}'), coalesce(p_rest, 0), coalesce(p_rest_by, '{}'), coalesce(p_helius, '{}'), coalesce(p_credits, 0), now())
  on conflict (day, src) do update set
    ws = public.pod_jsonb_add(u.ws, excluded.ws),
    rest_by = public.pod_jsonb_add(u.rest_by, excluded.rest_by),
    helius = public.pod_jsonb_add(u.helius, excluded.helius),
    rest = u.rest + excluded.rest,
    credits = u.credits + excluded.credits,
    updated_at = now();
end $$;

-- Retention: keep the free-tier database small.
create or replace function public.pod_prune(secret text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare a int; b int; c int; d int; e int; f int;
begin
  perform private.gr_check(secret);
  delete from public.pod_curve_ticks k where k.t < now() - interval '6 hours'
    and not exists (select 1 from public.pod_graduations g where g.mint = k.mint);
  get diagnostics a = row_count;
  delete from public.pod_trades where t < now() - interval '3 hours';
  get diagnostics b = row_count;
  delete from public.pod_candles where updated_at < now() - interval '3 hours';
  get diagnostics c = row_count;
  delete from public.pod_tokens tk where tk.status <> 'graduated' and tk.updated_at < now() - interval '12 hours'
    and not exists (select 1 from public.pod_calls pc where pc.mint = tk.mint);
  get diagnostics d = row_count;
  delete from public.pod_watch where expires_at < now() - interval '10 minutes';
  get diagnostics e = row_count;
  delete from public.pod_ohlcv_cache where fetched_at < now() - interval '2 days';
  get diagnostics f = row_count;
  return jsonb_build_object('ticks', a, 'trades', b, 'candles', c, 'tokens', d, 'watch', e, 'ohlcv', f);
end $$;

revoke all on function public.pod_ingest(text, text, jsonb, text) from public;
revoke all on function public.pod_usage_add(text, text, jsonb, int, jsonb, jsonb, numeric) from public;
revoke all on function public.pod_prune(text) from public;
revoke all on function public.pod_jsonb_add(jsonb, jsonb) from public;
grant execute on function public.pod_ingest(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.pod_usage_add(text, text, jsonb, int, jsonb, jsonb, numeric) to anon, authenticated;
grant execute on function public.pod_prune(text) to anon, authenticated;

-- Realtime fan-out for the tables the UI subscribes to.
do $$
declare t text;
begin
  foreach t in array array['pod_radar','pod_graduations','pod_tokens','pod_trades','pod_candles','pod_calls'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

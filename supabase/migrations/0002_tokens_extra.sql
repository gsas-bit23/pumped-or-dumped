-- pump.fun Mayhem mode flag + holder/buyer stats on tokens
alter table public.pod_tokens add column if not exists mayhem boolean not null default false;
alter table public.pod_tokens add column if not exists top_holder_pct real;
alter table public.pod_tokens add column if not exists buyers_24h int;
alter table public.pod_tokens add column if not exists sellers_24h int;
alter table public.pod_graduations add column if not exists mayhem boolean;
alter table public.pod_graduations add column if not exists top_holder_pct real;

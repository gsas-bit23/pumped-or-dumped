-- first-slot sniper wallets per token (for trade tape / chart markers)
alter table public.pod_tokens add column if not exists sniper_wallets jsonb;

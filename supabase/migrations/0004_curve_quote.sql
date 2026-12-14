-- pump.fun curves can be quoted in tokens other than SOL (e.g. WETH, WBTC). Store the quote asset and the
-- amount raised in its own units; sol_raised is only set for SOL-quoted curves.
alter table public.pod_tokens add column if not exists quote_symbol text;
alter table public.pod_tokens add column if not exists quote_raised double precision;
comment on column public.pod_tokens.quote_symbol is 'Bonding-curve quote asset (SOL, WETH, WBTC, ...); null = unknown quote mint';
comment on column public.pod_tokens.quote_raised is 'realQuoteReserves in whole quote units (SOL for SOL curves)';
comment on column public.pod_tokens.sol_raised is 'Real SOL in the curve; null when the curve is quoted in another token';

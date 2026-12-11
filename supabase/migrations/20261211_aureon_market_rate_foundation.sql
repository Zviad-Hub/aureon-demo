-- AUREON market-rate foundation.
-- DEMO_AUC remains non-redeemable. This stores independently sourced market
-- quotes for the future on-chain AUC asset; it does not invent a fixed peg,
-- enable cash-outs, or move funds.
--
-- Price convention: quote_amount = ETH received for 1 AUC (ETH per AUC).
-- Only a trusted server process may insert quotes. No quote is seeded here:
-- the AUC token has no live market until it is deployed and has real liquidity.

create table if not exists public.aureon_exchange_rate_snapshots (
  id uuid primary key default gen_random_uuid(),
  base_asset text not null check (base_asset = 'AUC'),
  quote_asset text not null check (quote_asset = 'ETH'),
  rate numeric(38, 18) not null check (rate > 0),
  source text not null check (length(btrim(source)) between 2 and 120),
  market_pair text not null check (length(btrim(market_pair)) between 3 and 80),
  observed_at timestamptz not null,
  valid_until timestamptz not null,
  created_at timestamptz not null default now(),
  constraint aureon_rate_valid_window check (valid_until > observed_at),
  constraint aureon_rate_max_age check (valid_until <= observed_at + interval '15 minutes')
);

create index if not exists aureon_exchange_rate_latest_idx
  on public.aureon_exchange_rate_snapshots(base_asset, quote_asset, observed_at desc);

alter table public.aureon_exchange_rate_snapshots enable row level security;
revoke all on public.aureon_exchange_rate_snapshots from public, anon, authenticated;
grant select, insert on public.aureon_exchange_rate_snapshots to service_role;
grant usage, select on sequence public.aureon_exchange_rate_snapshots_id_seq to service_role;

-- Immutable audit record: a quote can be superseded by a newer quote, never edited
-- or deleted by clients. Server-role is the only writer.
create or replace function public.aureon_get_current_market_rate()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate public.aureon_exchange_rate_snapshots%rowtype;
begin
  select * into v_rate
    from public.aureon_exchange_rate_snapshots
   where base_asset = 'AUC'
     and quote_asset = 'ETH'
     and observed_at <= pg_catalog.now()
     and valid_until > pg_catalog.now()
   order by observed_at desc
   limit 1;

  if not found then
    return pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'No fresh verified AUC/ETH market quote is available',
      'payouts_enabled', false
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'available', true,
    'base_asset', v_rate.base_asset,
    'quote_asset', v_rate.quote_asset,
    'rate', v_rate.rate,
    'source', v_rate.source,
    'market_pair', v_rate.market_pair,
    'observed_at', v_rate.observed_at,
    'valid_until', v_rate.valid_until,
    'payouts_enabled', false
  );
end;
$$;

revoke all on function public.aureon_get_current_market_rate()
  from public, anon, authenticated;
grant execute on function public.aureon_get_current_market_rate()
  to service_role;

-- Preserve the exact market quote used by any future payout without changing
-- the existing DEMO_AUC request behavior.
alter table public.aureon_withdrawal_requests
  add column if not exists quoted_asset text,
  add column if not exists quoted_rate numeric(38,18),
  add column if not exists quoted_amount numeric(38,18),
  add column if not exists quote_source text,
  add column if not exists quote_observed_at timestamptz;

alter table public.aureon_withdrawal_requests
  add constraint aureon_withdrawal_quote_fields_valid
  check (
    (quoted_asset is null and quoted_rate is null and quoted_amount is null
      and quote_source is null and quote_observed_at is null)
    or
    (quoted_asset = 'ETH' and quoted_rate > 0 and quoted_amount > 0
      and quote_source is not null and quote_observed_at is not null)
  );

comment on table public.aureon_exchange_rate_snapshots is
  'Trusted market quotes for future on-chain AUC conversion. Not populated until AUC has a live market.';
comment on column public.aureon_withdrawal_requests.quoted_rate is
  'Immutable-at-request-time market rate snapshot for future token-denominated payouts; null for DEMO_AUC test requests.';

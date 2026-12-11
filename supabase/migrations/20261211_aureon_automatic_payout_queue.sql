-- AUREON automatic payout queue foundation.
-- This creates durable, idempotent payout jobs, but deliberately does NOT send
-- transactions. Payouts remain disabled until a real AUC token, supported chain,
-- treasury, secure signer/relayer, market quote source, and operational limits
-- are configured and independently tested.

create table if not exists public.aureon_payout_control (
  singleton boolean primary key default true check (singleton),
  payouts_enabled boolean not null default false,
  network_mode text not null default 'disabled'
    check (network_mode in ('disabled', 'sepolia', 'mainnet')),
  chain_id bigint,
  asset_code text not null default 'AUC' check (asset_code = 'AUC'),
  token_contract_address text,
  treasury_address text,
  signer_key_reference text,
  market_data_source text,
  max_payout_units numeric(38,18) not null default 0 check (max_payout_units >= 0),
  daily_limit_units numeric(38,18) not null default 0 check (daily_limit_units >= 0),
  updated_at timestamptz not null default now(),
  constraint aureon_payout_control_addresses_valid check (
    (token_contract_address is null or token_contract_address ~* '^0x[0-9a-f]{40}$')
    and (treasury_address is null or treasury_address ~* '^0x[0-9a-f]{40}$')
  ),
  constraint aureon_payout_control_network_valid check (
    (network_mode = 'disabled' and payouts_enabled = false)
    or (network_mode = 'sepolia' and chain_id = 11155111)
    or (network_mode = 'mainnet' and chain_id = 1)
  ),
  constraint aureon_payout_control_enabled_requires_config check (
    payouts_enabled = false
    or (
      network_mode in ('sepolia','mainnet')
      and chain_id is not null
      and token_contract_address is not null
      and treasury_address is not null
      and signer_key_reference is not null
      and market_data_source is not null
      and max_payout_units > 0
      and daily_limit_units > 0
    )
  )
);

insert into public.aureon_payout_control(singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.aureon_payout_jobs (
  id uuid primary key default gen_random_uuid(),
  withdrawal_request_id uuid not null unique
    references public.aureon_withdrawal_requests(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  wallet_address text not null,
  request_type text not null check (request_type in ('deposit_refund','game_winnings')),
  credits_requested bigint not null check (credits_requested > 0),
  credits_net bigint not null check (credits_net > 0),
  asset_code text not null default 'DEMO_AUC' check (asset_code in ('DEMO_AUC','AUC')),
  status text not null default 'queued'
    check (status in ('queued','processing','paid','failed','manual_review','blocked')),
  idempotency_key text not null unique,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  tx_hash text,
  failure_code text,
  failure_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  constraint aureon_payout_job_tx_hash_valid
    check (tx_hash is null or tx_hash ~* '^0x[0-9a-f]{64}$'),
  constraint aureon_payout_job_paid_consistent
    check ((status = 'paid') = (paid_at is not null))
);

create index if not exists aureon_payout_jobs_queue_idx
  on public.aureon_payout_jobs(status, next_attempt_at, created_at);

alter table public.aureon_payout_control enable row level security;
alter table public.aureon_payout_jobs enable row level security;
revoke all on public.aureon_payout_control from public, anon, authenticated;
revoke all on public.aureon_payout_jobs from public, anon, authenticated;
grant select on public.aureon_payout_control to service_role;
grant select, insert, update on public.aureon_payout_jobs to service_role;

create or replace function public.enqueue_aureon_payout_job()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.aureon_payout_jobs (
    withdrawal_request_id, user_id, wallet_address, request_type,
    credits_requested, credits_net, asset_code, status, idempotency_key
  ) values (
    new.id, new.user_id, new.wallet_address, new.request_type,
    new.credits_requested, new.credits_net, 'DEMO_AUC', 'blocked',
    'aureon-withdrawal:' || new.id::text
  )
  on conflict (withdrawal_request_id) do nothing;

  return new;
end;
$$;

revoke all on function public.enqueue_aureon_payout_job()
  from public, anon, authenticated;

drop trigger if exists aureon_enqueue_payout_after_withdrawal
  on public.aureon_withdrawal_requests;

create trigger aureon_enqueue_payout_after_withdrawal
  after insert on public.aureon_withdrawal_requests
  for each row execute function public.enqueue_aureon_payout_job();

-- The worker may claim jobs only after an operator explicitly enables a fully
-- configured network. DEMO_AUC jobs are never claimable for on-chain payout.
create or replace function public.aureon_claim_payout_jobs(p_limit integer default 10)
returns setof public.aureon_payout_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 25 then
    raise exception 'invalid payout batch size';
  end if;

  if not exists (
    select 1
      from public.aureon_payout_control c
     where c.singleton = true
       and c.payouts_enabled = true
       and c.network_mode in ('sepolia','mainnet')
       and c.chain_id is not null
       and c.token_contract_address is not null
       and c.treasury_address is not null
       and c.signer_key_reference is not null
       and c.market_data_source is not null
       and c.max_payout_units > 0
       and c.daily_limit_units > 0
  ) then
    return;
  end if;

  return query
  with picked as (
    select j.id
      from public.aureon_payout_jobs j
     where j.asset_code = 'AUC'
       and j.status in ('queued','failed')
       and j.next_attempt_at <= pg_catalog.now()
       and j.attempt_count < 5
     order by j.created_at
     for update skip locked
     limit p_limit
  )
  update public.aureon_payout_jobs j
     set status = 'processing',
         attempt_count = j.attempt_count + 1,
         locked_until = pg_catalog.now() + interval '3 minutes',
         updated_at = pg_catalog.now(),
         failure_code = null,
         failure_message = null
    from picked
   where j.id = picked.id
  returning j.*;
end;
$$;

revoke all on function public.aureon_claim_payout_jobs(integer)
  from public, anon, authenticated;
grant execute on function public.aureon_claim_payout_jobs(integer)
  to service_role;

create or replace function public.aureon_get_payout_system_status()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'payouts_enabled', coalesce(c.payouts_enabled, false)
      and c.network_mode in ('sepolia','mainnet')
      and c.chain_id is not null
      and c.token_contract_address is not null
      and c.treasury_address is not null
      and c.max_payout_units > 0
      and c.daily_limit_units > 0,
    'network_mode', coalesce(c.network_mode, 'disabled'),
    'chain_id', c.chain_id,
    'asset_code', coalesce(c.asset_code, 'AUC'),
    'token_configured', c.token_contract_address is not null,
    'treasury_configured', c.treasury_address is not null,
    'signer_key_reference_configured', c.signer_key_reference is not null,
    'market_data_source_configured', c.market_data_source is not null,
    'market_quote_required', true,
    'note', 'Payouts remain disabled until secure signer/relayer, verified market quotes, limits, and end-to-end tests are complete.'
  )
  from (select 1) seed
  left join public.aureon_payout_control c on c.singleton = true;
$$;

revoke all on function public.aureon_get_payout_system_status()
  from public, anon, authenticated;
grant execute on function public.aureon_get_payout_system_status()
  to service_role;

comment on table public.aureon_payout_jobs is
  'Durable idempotent payout queue. DEMO_AUC rows are blocked and are not redeemable or transferable.';
comment on table public.aureon_payout_control is
  'Fail-closed payout feature control. Default disabled; signer readiness is managed outside the database.';

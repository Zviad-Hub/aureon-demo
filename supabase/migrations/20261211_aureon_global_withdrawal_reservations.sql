-- Serialize withdrawal reservations across all players and make client retries idempotent.
-- This is a database concurrency guard for DEMO_AUC credits; it does NOT
-- create or assert a real-token payout reserve. Real payouts remain disabled.

alter table public.aureon_withdrawal_requests
  add column if not exists idempotency_key uuid;

create unique index if not exists aureon_withdrawal_idempotency_key_uidx
  on public.aureon_withdrawal_requests (idempotency_key)
  where idempotency_key is not null;

create index if not exists aureon_withdrawal_active_user_idx
  on public.aureon_withdrawal_requests (user_id, created_at)
  where status in ('pending', 'approved', 'paid');

create index if not exists aureon_withdrawal_active_global_idx
  on public.aureon_withdrawal_requests (status, created_at)
  where status in ('pending', 'approved', 'paid');

drop function if exists public.create_aureon_withdrawal_request(uuid, text, bigint);

create function public.create_aureon_withdrawal_request(
  p_user_id uuid,
  p_request_type text,
  p_credits bigint,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_wallet text;
  v_own bigint := 0;
  v_reserved numeric := 0;
  v_fee numeric;
  v_net numeric;
  v_request_id uuid;
  v_processed_at timestamptz := pg_catalog.now();
  v_existing public.aureon_withdrawal_requests%rowtype;
begin
  if p_user_id is null or p_request_type not in ('deposit_refund','game_winnings','balance') then
    raise exception 'invalid withdrawal request';
  end if;
  if p_credits is null or p_credits < 1 then
    raise exception 'amount must be at least 1 AUC';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency key is required';
  end if;

  -- Serialize the short reservation transaction across all players.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('aureon:global-withdrawal-reservations', 0)
  );

  -- A retry with the same client key returns the original request, never
  -- creating a second reservation or a second payout job.
  select *
    into v_existing
    from public.aureon_withdrawal_requests
   where idempotency_key = p_idempotency_key
   for update;

  if found then
    if v_existing.user_id <> p_user_id then
      raise exception 'idempotency key belongs to another player';
    end if;
    return pg_catalog.jsonb_build_object(
      'request_id', v_existing.id,
      'request_type', v_existing.request_type,
      'credits_requested', v_existing.credits_requested,
      'fee_credits', v_existing.fee_credits,
      'credits_net', v_existing.credits_net,
      'wallet_address', v_existing.wallet_address,
      'network', v_existing.network,
      'status', v_existing.status,
      'automatically_approved', v_existing.status = 'approved',
      'payout_sent', v_existing.tx_hash is not null,
      'replayed', true
    );
  end if;

  -- Keep the per-player lock and account row lock as additional protection.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':balance', 0)
  );

  select wallet_address
    into v_wallet
    from public.user_wallet_links
   where user_id = p_user_id
     and verified_at is not null;

  if v_wallet is null then
    raise exception 'verified wallet is not linked';
  end if;

  select withdrawable_balance
    into v_own
    from public.demo_credit_accounts
   where user_id = p_user_id
   for update;

  if not found then
    raise exception 'player credit account is missing';
  end if;

  select coalesce(sum(credits_requested), 0)
    into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and status in ('pending','approved','paid');

  if p_credits > greatest(v_own - v_reserved, 0) then
    raise exception 'requested amount exceeds available player-owned AUC';
  end if;

  v_fee := greatest(0.01, round(p_credits::numeric * 0.01, 2));
  v_net := p_credits - v_fee;

  if v_net <= 0 then
    raise exception 'amount is too small after the 1 percent fee';
  end if;

  insert into public.aureon_withdrawal_requests
    (user_id, request_type, credits_requested, fee_credits, credits_net,
     wallet_address, status, admin_note, processed_at, idempotency_key)
  values
    (p_user_id, 'balance', p_credits, v_fee, v_net, v_wallet,
     'approved',
     'Automatically approved after server-side balance and verified-wallet checks. Payout remains disabled until real asset configuration is completed.',
     v_processed_at, p_idempotency_key)
  returning id into v_request_id;

  return pg_catalog.jsonb_build_object(
    'request_id', v_request_id,
    'request_type', 'balance',
    'credits_requested', p_credits,
    'fee_credits', v_fee,
    'credits_net', v_net,
    'wallet_address', v_wallet,
    'network', 'sepolia',
    'status', 'approved',
    'automatically_approved', true,
    'payout_sent', false,
    'replayed', false
  );
end;
$function$;

revoke all on function public.create_aureon_withdrawal_request(uuid, text, bigint, uuid) from public, anon, authenticated;
grant execute on function public.create_aureon_withdrawal_request(uuid, text, bigint, uuid) to service_role;

-- Operational visibility into all outstanding requests. These are DEMO_AUC
-- credit obligations, not proof of real AUC/ETH backing or on-chain payment.
create or replace function public.aureon_get_withdrawal_obligation_summary()
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'asset', 'DEMO_AUC',
    'is_real_asset_reserve', false,
    'outstanding_request_count',
      count(*) filter (where status in ('pending','approved','paid')),
    'gross_reserved_demo_credits',
      coalesce(sum(credits_requested) filter (where status in ('pending','approved','paid')), 0),
    'net_demo_credits',
      coalesce(sum(credits_net) filter (where status in ('pending','approved','paid')), 0),
    'pending_count', count(*) filter (where status = 'pending'),
    'approved_count', count(*) filter (where status = 'approved'),
    'paid_count', count(*) filter (where status = 'paid'),
    'note', 'DEMO_AUC only. Real payout backing must be separately verified on-chain before production payouts are enabled.'
  )
  from public.aureon_withdrawal_requests;
$function$;

revoke all on function public.aureon_get_withdrawal_obligation_summary() from public, anon, authenticated;
grant execute on function public.aureon_get_withdrawal_obligation_summary() to service_role;

comment on function public.create_aureon_withdrawal_request(uuid, text, bigint) is
  'Atomically reserves a player withdrawal. A global transaction advisory lock serializes concurrent requests across players; a per-player lock protects the player balance. DEMO_AUC only while real payouts are disabled.';

comment on function public.aureon_get_withdrawal_obligation_summary() is
  'Service-role-only aggregate of outstanding DEMO_AUC withdrawal requests. Not a real-asset reserve attestation.';

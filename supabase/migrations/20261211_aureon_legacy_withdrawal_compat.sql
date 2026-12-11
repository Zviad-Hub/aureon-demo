-- Keep old site versions functional during rollout while all eligibility
-- calculations use the same player-owned balance.
create or replace function public.get_aureon_withdrawal_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_wallet_verified boolean := false;
  v_free bigint := 0;
  v_own bigint := 0;
  v_reserved numeric := 0;
  v_available numeric := 0;
begin
  if p_user_id is null then raise exception 'user_id is required'; end if;
  select wallet_address, (verified_at is not null)
    into v_wallet, v_wallet_verified
    from public.user_wallet_links where user_id = p_user_id;
  select free_spin_balance, withdrawable_balance
    into v_free, v_own
    from public.demo_credit_accounts where user_id = p_user_id;
  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id and status in ('pending','approved','paid');
  v_available := greatest(coalesce(v_own,0) - v_reserved, 0);

  return pg_catalog.jsonb_build_object(
    'wallet_verified', coalesce(v_wallet_verified, false),
    'wallet_address', v_wallet,
    'free_spin', pg_catalog.jsonb_build_object('balance', coalesce(v_free,0), 'withdrawable', false),
    'withdrawable', pg_catalog.jsonb_build_object(
      'balance', coalesce(v_own,0), 'reserved', v_reserved, 'available', v_available
    ),
    -- Legacy aliases expose the same unified balance to older deployed clients.
    'deposit_refund', pg_catalog.jsonb_build_object(
      'earned', coalesce(v_own,0), 'reserved', v_reserved, 'available', v_available
    ),
    'game_winnings', pg_catalog.jsonb_build_object(
      'net_eligible', coalesce(v_own,0), 'reserved', v_reserved, 'available', v_available
    ),
    'asset', 'DEMO_AUC',
    'payouts_enabled', false,
    'note', 'DEMO_AUC is a test credit only and is not cash or an on-chain redeemable asset.'
  );
end;
$$;

create or replace function public.create_aureon_withdrawal_request(
  p_user_id uuid, p_request_type text, p_credits bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_own bigint := 0;
  v_reserved numeric := 0;
  v_fee numeric;
  v_net numeric;
  v_request_id uuid;
begin
  if p_user_id is null or p_request_type not in ('deposit_refund','game_winnings','balance') then
    raise exception 'invalid withdrawal request';
  end if;
  if p_credits is null or p_credits < 1 then raise exception 'amount must be at least 1 AUC'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':balance', 0));
  select wallet_address into v_wallet
    from public.user_wallet_links where user_id = p_user_id and verified_at is not null;
  if v_wallet is null then raise exception 'verified wallet is not linked'; end if;

  select withdrawable_balance into v_own
    from public.demo_credit_accounts where user_id = p_user_id for update;
  if not found then raise exception 'player credit account is missing'; end if;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id and status in ('pending','approved','paid');
  if p_credits > greatest(v_own - v_reserved, 0) then
    raise exception 'requested amount exceeds available player-owned AUC';
  end if;

  v_fee := greatest(0.01, round(p_credits::numeric * 0.01, 2));
  v_net := p_credits - v_fee;
  if v_net <= 0 then raise exception 'amount is too small after the 1 percent fee'; end if;

  insert into public.aureon_withdrawal_requests
    (user_id, request_type, credits_requested, fee_credits, credits_net, wallet_address)
  values (p_user_id, p_request_type, p_credits, v_fee, v_net, v_wallet)
  returning id into v_request_id;

  return pg_catalog.jsonb_build_object(
    'request_id', v_request_id, 'request_type', p_request_type,
    'credits_requested', p_credits, 'fee_credits', v_fee, 'credits_net', v_net,
    'wallet_address', v_wallet, 'network', 'sepolia', 'status', 'pending', 'payout_sent', false
  );
end;
$$;

revoke all on function public.get_aureon_withdrawal_eligibility(uuid) from public, anon, authenticated;
grant execute on function public.get_aureon_withdrawal_eligibility(uuid) to service_role;
revoke all on function public.create_aureon_withdrawal_request(uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.create_aureon_withdrawal_request(uuid,text,bigint) to service_role;

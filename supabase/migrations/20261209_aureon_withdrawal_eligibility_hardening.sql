-- AUREON withdrawal eligibility hardening.
-- Until game outcomes are generated and recorded by a trusted server-side engine,
-- game winnings withdrawals remain disabled. Browser/localStorage balances are never payout evidence.

create or replace function public.create_aureon_withdrawal_request(
  p_user_id uuid,
  p_request_type text,
  p_credits bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_available numeric := 0;
  v_reserved numeric := 0;
  v_fee bigint;
  v_net bigint;
  v_request_id uuid;
begin
  if p_user_id is null or p_request_type is null
     or p_request_type not in ('deposit_refund','game_winnings') then
    raise exception 'invalid withdrawal request';
  end if;
  if p_credits is null or p_credits <= 1 then
    raise exception 'amount must be at least 2 whole credits after fee';
  end if;

  -- Serialize requests per user and request type to prevent concurrent over-reservation.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_request_type, 0)
  );

  select wallet_address into v_wallet
    from public.user_wallet_links
   where user_id = p_user_id;
  if v_wallet is null then
    raise exception 'verified wallet is not linked';
  end if;

  if p_request_type = 'game_winnings' then
    raise exception 'game winnings withdrawal is temporarily disabled until server-side game results are securely recorded';
  end if;

  -- Only positive, server-verified Sepolia deposits are eligible for a demo refund.
  -- The 500-credit welcome_gift and browser game balance are excluded.
  select coalesce(sum(amount), 0) into v_available
    from public.demo_credit_ledger
   where user_id = p_user_id
     and entry_type = 'testnet_credit'
     and amount > 0;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and request_type = p_request_type
     and status in ('pending','approved','paid');

  if p_credits > greatest(v_available - v_reserved, 0) then
    raise exception 'requested amount exceeds verified eligible deposit credits';
  end if;

  v_fee := greatest(1, ceil(p_credits * 0.01)::bigint);
  if v_fee >= p_credits then
    raise exception 'amount is too small after the 1 percent fee';
  end if;
  v_net := p_credits - v_fee;

  insert into public.aureon_withdrawal_requests
    (user_id, request_type, credits_requested, fee_credits, credits_net, wallet_address)
  values
    (p_user_id, p_request_type, p_credits, v_fee, v_net, v_wallet)
  returning id into v_request_id;

  return jsonb_build_object(
    'request_id', v_request_id,
    'request_type', p_request_type,
    'credits_requested', p_credits,
    'fee_credits', v_fee,
    'credits_net', v_net,
    'wallet_address', v_wallet,
    'network', 'sepolia',
    'status', 'pending',
    'payout_sent', false
  );
end;
$$;

revoke all on function public.create_aureon_withdrawal_request(uuid,text,bigint)
  from public, anon, authenticated;
grant execute on function public.create_aureon_withdrawal_request(uuid,text,bigint)
  to service_role;

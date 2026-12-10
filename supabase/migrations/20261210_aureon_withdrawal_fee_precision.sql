-- AUREON: calculate the 1% withdrawal fee to two decimal places.
-- This changes accounting precision only; requests remain queued for admin review.
alter table public.aureon_withdrawal_requests
  alter column fee_credits type numeric(20,2) using fee_credits::numeric(20,2),
  alter column credits_net type numeric(20,2) using credits_net::numeric(20,2);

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
  v_fee numeric(20,2);
  v_net numeric(20,2);
  v_request_id uuid;
begin
  if p_user_id is null or p_request_type is null
     or p_request_type not in ('deposit_refund','game_winnings') then
    raise exception 'invalid withdrawal request';
  end if;
  if p_credits is null or p_credits <= 1 then
    raise exception 'amount must be at least 2 whole credits after fee';
  end if;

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

  v_fee := round(p_credits::numeric * 0.01, 2);
  if v_fee >= p_credits then
    raise exception 'amount is too small after the 1 percent fee';
  end if;
  v_net := p_credits::numeric - v_fee;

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

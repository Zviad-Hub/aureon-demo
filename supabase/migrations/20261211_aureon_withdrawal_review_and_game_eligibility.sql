-- AUREON withdrawal eligibility and manual admin review.
-- DEMO AUC only. No on-chain transfer or real-money payout is performed.

alter table public.aureon_withdrawal_requests
  add column if not exists processed_by uuid references auth.users(id);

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

  if p_request_type = 'deposit_refund' then
    -- Only verified positive Sepolia testnet credits qualify.
    select coalesce(sum(amount), 0) into v_available
      from public.demo_credit_ledger
     where user_id = p_user_id
       and entry_type = 'testnet_credit'
       and amount > 0;
  else
    -- Only trusted server-settled game entries count. Net result is wins minus stakes.
    -- welcome_gift, deposits, admin adjustments and browser balances are excluded.
    select greatest(coalesce(sum(amount), 0), 0) into v_available
      from public.demo_credit_ledger
     where user_id = p_user_id
       and entry_type in ('game_win','game_debit');
  end if;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and request_type = p_request_type
     and status in ('pending','approved','paid');

  if p_credits > greatest(v_available - v_reserved, 0) then
    raise exception 'requested amount exceeds verified eligible credits';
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

create or replace function public.admin_process_aureon_withdrawal(
  p_request_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.aureon_withdrawal_requests%rowtype;
begin
  if p_request_id is null or p_admin_id is null
     or p_decision not in ('approved','rejected') then
    raise exception 'invalid withdrawal decision';
  end if;

  select * into v_request
    from public.aureon_withdrawal_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'withdrawal request not found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'only pending withdrawal requests can be processed';
  end if;

  update public.aureon_withdrawal_requests
     set status = p_decision,
         admin_note = nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_admin_note,'')), 500), ''),
         processed_by = p_admin_id,
         processed_at = pg_catalog.now()
   where id = p_request_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'request_id', p_request_id,
    'status', p_decision,
    'processed_by', p_admin_id,
    'processed_at', pg_catalog.now(),
    'payout_sent', false
  );
end;
$$;

revoke all on function public.admin_process_aureon_withdrawal(uuid,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.admin_process_aureon_withdrawal(uuid,uuid,text,text)
  to service_role;

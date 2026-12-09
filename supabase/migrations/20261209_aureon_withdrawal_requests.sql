-- AUREON withdrawal request queue (Sepolia demo only).
-- Requests are NOT automatic payouts. An administrator must verify and process them.
-- Real-money cash-out is not enabled by this migration.

create table if not exists public.aureon_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('deposit_refund','game_winnings')),
  credits_requested bigint not null check (credits_requested > 0),
  fee_credits bigint not null check (fee_credits >= 0),
  credits_net bigint not null check (credits_net > 0),
  wallet_address text not null,
  network text not null default 'sepolia' check (network = 'sepolia'),
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid','cancelled')),
  tx_hash text,
  admin_note text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint aureon_withdrawal_tx_hash_format
    check (tx_hash is null or tx_hash ~ '^0x[a-fA-F0-9]{64}$')
);

create index if not exists aureon_withdrawal_user_created_idx
  on public.aureon_withdrawal_requests(user_id, created_at desc);
create index if not exists aureon_withdrawal_status_created_idx
  on public.aureon_withdrawal_requests(status, created_at);

alter table public.aureon_withdrawal_requests enable row level security;
drop policy if exists "Players can read own withdrawal requests" on public.aureon_withdrawal_requests;
create policy "Players can read own withdrawal requests"
  on public.aureon_withdrawal_requests for select
  to authenticated using (auth.uid() = user_id);

revoke all on public.aureon_withdrawal_requests from anon, authenticated;
grant select on public.aureon_withdrawal_requests to authenticated;
grant all on public.aureon_withdrawal_requests to service_role;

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
  v_available numeric;
  v_reserved numeric;
  v_fee bigint;
  v_net bigint;
  v_request_id uuid;
begin
  if p_user_id is null or p_request_type not in ('deposit_refund','game_winnings') then
    raise exception 'invalid withdrawal request';
  end if;
  if p_credits is null or p_credits <= 0 then
    raise exception 'amount must be a positive whole number of credits';
  end if;

  select wallet_address into v_wallet
    from public.user_wallet_links
   where user_id = p_user_id;
  if v_wallet is null then
    raise exception 'verified wallet is not linked';
  end if;

  if p_request_type = 'deposit_refund' then
    select coalesce(sum(amount),0) into v_available
      from public.demo_credit_ledger
     where user_id = p_user_id and entry_type = 'testnet_credit';
  else
    -- Only server-recorded game ledger entries count. Browser/localStorage wins do not.
    select greatest(coalesce(sum(amount),0),0) into v_available
      from public.demo_credit_ledger
     where user_id = p_user_id and entry_type in ('game_win','game_debit');
  end if;

  select coalesce(sum(credits_requested),0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and request_type = p_request_type
     and status in ('pending','approved','paid');

  if p_credits > greatest(v_available - v_reserved,0) then
    raise exception 'requested amount exceeds verified eligible credits';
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

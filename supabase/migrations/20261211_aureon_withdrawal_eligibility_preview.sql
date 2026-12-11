-- Server-only withdrawal eligibility preview.
-- Uses only verified server ledger entries; does not create a request or send funds.
create or replace function public.get_aureon_withdrawal_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_wallet_verified boolean := false;
  v_deposit_total bigint := 0;
  v_deposit_reserved bigint := 0;
  v_game_net bigint := 0;
  v_game_reserved bigint := 0;
begin
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;

  select wallet_address, (verified_at is not null)
    into v_wallet, v_wallet_verified
    from public.user_wallet_links
   where user_id = p_user_id;

  select coalesce(sum(amount), 0)::bigint into v_deposit_total
    from public.demo_credit_ledger
   where user_id = p_user_id
     and entry_type = 'testnet_credit'
     and amount > 0;

  select coalesce(sum(credits_requested), 0)::bigint into v_deposit_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and request_type = 'deposit_refund'
     and status in ('pending', 'approved', 'paid');

  select greatest(coalesce(sum(amount), 0), 0)::bigint into v_game_net
    from public.demo_credit_ledger
   where user_id = p_user_id
     and entry_type in ('game_win', 'game_debit');

  select coalesce(sum(credits_requested), 0)::bigint into v_game_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id
     and request_type = 'game_winnings'
     and status in ('pending', 'approved', 'paid');

  return pg_catalog.jsonb_build_object(
    'wallet_verified', coalesce(v_wallet_verified, false),
    'wallet_address', v_wallet,
    'deposit_refund', pg_catalog.jsonb_build_object(
      'earned', v_deposit_total,
      'reserved', v_deposit_reserved,
      'available', greatest(v_deposit_total - v_deposit_reserved, 0)
    ),
    'game_winnings', pg_catalog.jsonb_build_object(
      'net_eligible', v_game_net,
      'reserved', v_game_reserved,
      'available', greatest(v_game_net - v_game_reserved, 0)
    ),
    'asset', 'DEMO_AUC',
    'payouts_enabled', false,
    'note', 'These are non-redeemable demo credits. This preview does not represent cash or on-chain funds.'
  );
end;
$$;

revoke all on function public.get_aureon_withdrawal_eligibility(uuid)
  from public, anon, authenticated;
grant execute on function public.get_aureon_withdrawal_eligibility(uuid)
  to service_role;

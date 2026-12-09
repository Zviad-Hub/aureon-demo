-- AUREON: atomically consume a verified wallet-link challenge and save the wallet link.
-- The Edge Function must verify the EIP-191 signature BEFORE calling this RPC.
create or replace function public.consume_wallet_link_challenge(
  p_challenge_id uuid,
  p_user_id uuid,
  p_wallet_address text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consumed_id uuid;
begin
  update public.wallet_link_challenges
     set consumed_at = pg_catalog.now()
   where id = p_challenge_id
     and user_id = p_user_id
     and pg_catalog.lower(wallet_address) = pg_catalog.lower(p_wallet_address)
     and consumed_at is null
     and expires_at > pg_catalog.now()
  returning id into v_consumed_id;

  if v_consumed_id is null then
    return false;
  end if;

  insert into public.user_wallet_links (user_id, wallet_address, verified_at)
  values (p_user_id, p_wallet_address, pg_catalog.now())
  on conflict (user_id)
  do update set
    wallet_address = excluded.wallet_address,
    verified_at = excluded.verified_at;

  return true;
end;
$$;

revoke all on function public.consume_wallet_link_challenge(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.consume_wallet_link_challenge(uuid, uuid, text) to service_role;

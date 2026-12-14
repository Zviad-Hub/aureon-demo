-- Additive hardening for the existing DEMO-only treasure reward path.
-- This migration does not change live AUC contracts or enable real-money payouts.
alter table public.aureon_treasure_claims
  add constraint aureon_treasure_claims_demo_reward_cap
  check (reward_amount between 1 and 2000);

create or replace function public.get_aureon_treasure_options(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last_claim_at timestamptz;
  v_wins bigint;
  v_stake bigint;
begin
  if p_user_id is null then raise exception 'user_id is required'; end if;

  select max(c.created_at) into v_last_claim_at
    from public.aureon_treasure_claims c
   where c.user_id = p_user_id;

  select count(*), (array_agg(r.stake order by r.created_at desc))[1]
    into v_wins, v_stake
    from public.aureon_game_rounds r
   where r.user_id = p_user_id
     and r.win_amount > 0
     and (v_last_claim_at is null or r.created_at > v_last_claim_at);

  if coalesce(v_wins, 0) >= 8 and (v_stake is null or v_stake < 5 or v_stake > 1000) then
    raise exception 'treasure source stake is outside the demo allowlist';
  end if;

  return pg_catalog.jsonb_build_object(
    'eligible', coalesce(v_wins, 0) >= 8,
    'wins', coalesce(v_wins, 0),
    'requiredWins', 8,
    'lastWinStake', coalesce(v_stake, 0),
    'prizes', case when coalesce(v_wins, 0) >= 8 then
      pg_catalog.jsonb_build_array(v_stake, pg_catalog.ceil(v_stake::numeric * 1.5)::bigint, v_stake * 2)
      else '[]'::jsonb end
  );
end;
$$;

create or replace function public.claim_aureon_treasure(
  p_user_id uuid,
  p_claim_id uuid,
  p_chest_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.aureon_treasure_claims%rowtype;
  v_last_claim_at timestamptz;
  v_wins bigint;
  v_source_round_id uuid;
  v_stake bigint;
  v_reward bigint;
  v_balance bigint;
  v_game_rows integer;
begin
  if p_user_id is null or p_claim_id is null or p_chest_index is null or p_chest_index not in (0, 1, 2) then
    raise exception 'invalid treasure claim';
  end if;

  select * into v_existing
    from public.aureon_treasure_claims
   where claim_id = p_claim_id;

  if found then
    if v_existing.user_id <> p_user_id or v_existing.chest_index <> p_chest_index then
      raise exception 'claim id belongs to another request';
    end if;
    select a.balance into v_balance
      from public.demo_credit_accounts a
     where a.user_id = p_user_id;
    return pg_catalog.jsonb_build_object(
      'claim_id', v_existing.claim_id,
      'reward_amount', v_existing.reward_amount,
      'balance', v_balance,
      'replayed', true
    );
  end if;

  select a.balance into v_balance
    from public.demo_credit_accounts a
   where a.user_id = p_user_id
   for update;
  if not found then raise exception 'player credit account is missing'; end if;

  select max(c.created_at) into v_last_claim_at
    from public.aureon_treasure_claims c
   where c.user_id = p_user_id;

  select count(*), (array_agg(r.round_id order by r.created_at desc))[1],
         (array_agg(r.stake order by r.created_at desc))[1]
    into v_wins, v_source_round_id, v_stake
    from public.aureon_game_rounds r
   where r.user_id = p_user_id
     and r.win_amount > 0
     and (v_last_claim_at is null or r.created_at > v_last_claim_at);

  if coalesce(v_wins, 0) < 8 or v_source_round_id is null then
    raise exception 'treasure is not ready: eight winning rounds are required';
  end if;
  if v_stake is null or v_stake not in (5, 10, 20, 25, 50, 100, 250, 500, 1000) then
    raise exception 'treasure source stake is outside the demo allowlist';
  end if;

  v_reward := case p_chest_index
    when 0 then v_stake
    when 1 then pg_catalog.ceil(v_stake::numeric * 1.5)::bigint
    when 2 then v_stake * 2
  end;
  if v_reward is null or v_reward < 1 or v_reward > 2000 then
    raise exception 'treasure reward exceeds the demo safety cap';
  end if;

  insert into public.aureon_treasure_claims
    (claim_id, user_id, chest_index, reward_amount, source_round_id)
  values
    (p_claim_id, p_user_id, p_chest_index, v_reward, v_source_round_id);

  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, description)
  values
    (p_user_id, 'treasure_win', v_reward,
     'Server-authoritative AUREON treasure chest reward');

  update public.demo_credit_accounts
     set balance = balance + v_reward,
         withdrawable_balance = withdrawable_balance + v_reward,
         updated_at = pg_catalog.now()
   where user_id = p_user_id
   returning balance into v_balance;

  update public.player_game_state
     set state = pg_catalog.jsonb_set(
       coalesce(state, '{}'::jsonb),
       '{balance}',
       pg_catalog.to_jsonb(v_balance),
       true
     ),
     updated_at = pg_catalog.now()
   where user_id = p_user_id;

  get diagnostics v_game_rows = row_count;
  if v_game_rows <> 1 then
    raise exception 'player game state missing; treasure credit rolled back';
  end if;

  return pg_catalog.jsonb_build_object(
    'claim_id', p_claim_id,
    'reward_amount', v_reward,
    'balance', v_balance,
    'replayed', false
  );
end;
$$;

revoke all on function public.get_aureon_treasure_options(uuid)
  from public, anon, authenticated;
grant execute on function public.get_aureon_treasure_options(uuid)
  to service_role;

revoke all on function public.claim_aureon_treasure(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.claim_aureon_treasure(uuid, uuid, integer)
  to service_role;

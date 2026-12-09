-- AUREON: server-authoritative treasure rewards for demo AUC only.
-- A chest can be claimed once per eligible set of eight winning rounds.
-- Client-supplied reward amounts are never trusted.

alter table public.demo_credit_ledger
  drop constraint if exists demo_credit_ledger_entry_type_check;

alter table public.demo_credit_ledger
  add constraint demo_credit_ledger_entry_type_check
  check (entry_type in ('welcome_gift','testnet_credit','game_debit','game_win','treasure_win','admin_adjustment'));

create table if not exists public.aureon_treasure_claims (
  claim_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  chest_index integer not null check (chest_index in (0, 1, 2)),
  reward_amount bigint not null check (reward_amount > 0),
  source_round_id uuid not null unique references public.aureon_game_rounds(round_id),
  created_at timestamptz not null default now()
);

create index if not exists aureon_treasure_claims_user_created_idx
  on public.aureon_treasure_claims(user_id, created_at desc);

alter table public.aureon_treasure_claims enable row level security;
revoke all on public.aureon_treasure_claims from public, anon, authenticated;
grant select on public.aureon_treasure_claims to authenticated;
drop policy if exists "Players can read own treasure claims" on public.aureon_treasure_claims;
create policy "Players can read own treasure claims"
  on public.aureon_treasure_claims for select
  to authenticated using (auth.uid() = user_id);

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

  -- A retried request returns its original reward without crediting twice.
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

  -- Serialize claims and game settlements for this account.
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

  v_reward := case p_chest_index
    when 0 then v_stake
    when 1 then pg_catalog.ceil(v_stake::numeric * 1.5)::bigint
    when 2 then v_stake * 2
  end;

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

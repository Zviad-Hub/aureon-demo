-- AUREON: server-authoritative game rounds.
-- This migration adds the atomic ledger operation used by the trusted Edge Function.
-- It does NOT enable real-money payouts; game winnings remain demo credits until
-- the multi-network treasury and compliance layers are separately completed.

create table if not exists public.aureon_game_rounds (
  round_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stake bigint not null check (stake in (5, 10, 20, 25)),
  win_amount bigint not null default 0 check (win_amount >= 0),
  outcome jsonb not null,
  created_at timestamptz not null default now(),
  constraint aureon_game_rounds_max_win
    check (win_amount <= stake * 32)
);

create index if not exists aureon_game_rounds_user_created_idx
  on public.aureon_game_rounds(user_id, created_at desc);

alter table public.aureon_game_rounds enable row level security;

drop policy if exists "Players can read own game rounds" on public.aureon_game_rounds;
create policy "Players can read own game rounds"
  on public.aureon_game_rounds for select
  to authenticated using (auth.uid() = user_id);

revoke all on public.aureon_game_rounds from anon, authenticated;
grant select on public.aureon_game_rounds to authenticated;
grant all on public.aureon_game_rounds to service_role;

create or replace function public.settle_aureon_game_round(
  p_user_id uuid,
  p_round_id uuid,
  p_stake bigint,
  p_win_amount bigint,
  p_outcome jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance bigint;
  v_existing public.aureon_game_rounds%rowtype;
  v_round public.aureon_game_rounds%rowtype;
begin
  if p_user_id is null or p_round_id is null then
    raise exception 'invalid game round identity';
  end if;
  if p_stake not in (5, 10, 20, 25) then
    raise exception 'invalid stake';
  end if;
  if p_win_amount is null or p_win_amount < 0 or p_win_amount > p_stake * 32 then
    raise exception 'invalid win amount';
  end if;
  if p_outcome is null
     or pg_catalog.jsonb_typeof(p_outcome->'grid') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'grid') <> 3
     or pg_catalog.jsonb_typeof(p_outcome->'selectedLines') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'selectedLines') < 1
     or pg_catalog.jsonb_array_length(p_outcome->'selectedLines') > 3 then
    raise exception 'invalid game outcome';
  end if;

  -- Idempotency: a retried request returns its original result without charging twice.
  select * into v_existing
    from public.aureon_game_rounds
   where round_id = p_round_id;

  if found then
    if v_existing.user_id <> p_user_id then
      raise exception 'round id belongs to another player';
    end if;
    select balance into v_balance
      from public.demo_credit_accounts
     where user_id = p_user_id;
    return pg_catalog.jsonb_build_object(
      'round_id', v_existing.round_id,
      'balance', v_balance,
      'win_amount', v_existing.win_amount,
      'outcome', v_existing.outcome,
      'replayed', true
    );
  end if;

  select balance into v_balance
    from public.demo_credit_accounts
   where user_id = p_user_id
   for update;

  if not found then
    raise exception 'player credit account is missing';
  end if;
  if v_balance < p_stake then
    raise exception 'insufficient credits';
  end if;

  insert into public.aureon_game_rounds
    (round_id, user_id, stake, win_amount, outcome)
  values
    (p_round_id, p_user_id, p_stake, p_win_amount, p_outcome)
  returning * into v_round;

  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, description)
  values
    (p_user_id, 'game_debit', -p_stake, 'Server-settled AUREON game stake');

  if p_win_amount > 0 then
    insert into public.demo_credit_ledger
      (user_id, entry_type, amount, description)
    values
      (p_user_id, 'game_win', p_win_amount, 'Server-settled AUREON game winnings');
  end if;

  update public.demo_credit_accounts
     set balance = balance - p_stake + p_win_amount,
         updated_at = now()
   where user_id = p_user_id
   returning balance into v_balance;

  update public.player_game_state
     set state = pg_catalog.jsonb_set(
       coalesce(state, '{}'::jsonb),
       '{balance}',
       pg_catalog.to_jsonb(v_balance),
       true
     ),
     updated_at = now()
   where user_id = p_user_id;

  return pg_catalog.jsonb_build_object(
    'round_id', v_round.round_id,
    'balance', v_balance,
    'win_amount', v_round.win_amount,
    'outcome', v_round.outcome,
    'replayed', false
  );
end;
$$;

revoke all on function public.settle_aureon_game_round(uuid, uuid, bigint, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.settle_aureon_game_round(uuid, uuid, bigint, bigint, jsonb)
  to service_role;

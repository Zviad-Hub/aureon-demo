-- AUREON PHARAOH: server-authoritative rounds and shared AUC settlement.
create table if not exists public.aureon_pharaoh_rounds (
  round_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stake bigint not null check (stake = any (array[5,10,20,25,50,100,250,500,1000]::bigint[])),
  win_amount bigint not null default 0 check (win_amount >= 0 and win_amount <= stake * 250),
  outcome jsonb not null,
  jackpot_claimed boolean not null default false,
  pyramid_claimed boolean not null default false,
  created_at timestamptz not null default pg_catalog.now(),
  constraint aureon_pharaoh_rounds_valid_outcome check (
    pg_catalog.jsonb_typeof(outcome->'grid') = 'array'
    and pg_catalog.jsonb_array_length(outcome->'grid') = 15
    and pg_catalog.jsonb_typeof(outcome->'paylines') = 'array'
    and pg_catalog.jsonb_array_length(outcome->'paylines') = 25
    and pg_catalog.jsonb_typeof(outcome->'winningLines') = 'array'
  )
);
create index if not exists aureon_pharaoh_rounds_user_created_idx
  on public.aureon_pharaoh_rounds(user_id, created_at desc);
alter table public.aureon_pharaoh_rounds enable row level security;
drop policy if exists "Players can read own Pharaoh rounds" on public.aureon_pharaoh_rounds;
create policy "Players can read own Pharaoh rounds"
  on public.aureon_pharaoh_rounds for select
  to authenticated using ((select auth.uid()) = user_id);
revoke all on public.aureon_pharaoh_rounds from anon, authenticated;
grant select on public.aureon_pharaoh_rounds to authenticated;
grant all on public.aureon_pharaoh_rounds to service_role;

create table if not exists public.aureon_pharaoh_jackpot_pools (
  level_id text primary key check (level_id = any (array['sand','silver','gold','pharaoh']::text[])),
  amount numeric(20,2) not null check (amount >= 0),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.aureon_pharaoh_jackpot_pools enable row level security;
revoke all on public.aureon_pharaoh_jackpot_pools from anon, authenticated;
grant all on public.aureon_pharaoh_jackpot_pools to service_role;
insert into public.aureon_pharaoh_jackpot_pools(level_id,amount)
values ('sand',500),('silver',2500),('gold',10000),('pharaoh',100000)
on conflict(level_id) do nothing;

create or replace function public.settle_aureon_pharaoh_round(
  p_user_id uuid,p_round_id uuid,p_stake bigint,p_win_amount bigint,p_outcome jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_free bigint; v_own bigint; v_balance bigint;
  v_free_stake bigint := 0; v_own_stake bigint := 0; v_reserved numeric := 0;
  v_existing public.aureon_pharaoh_rounds%rowtype;
  v_round public.aureon_pharaoh_rounds%rowtype;
begin
  if p_user_id is null or p_round_id is null then raise exception 'invalid pharaoh round identity'; end if;
  if p_stake not in (5,10,20,25,50,100,250,500,1000) then raise exception 'invalid pharaoh stake'; end if;
  if p_win_amount is null or p_win_amount < 0 or p_win_amount > p_stake * 250 then raise exception 'invalid pharaoh win amount'; end if;
  if p_outcome is null
     or pg_catalog.jsonb_typeof(p_outcome->'grid') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'grid') <> 15
     or pg_catalog.jsonb_typeof(p_outcome->'paylines') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'paylines') <> 25
     or pg_catalog.jsonb_typeof(p_outcome->'winningLines') is distinct from 'array' then
    raise exception 'invalid pharaoh outcome';
  end if;

  select * into v_existing from public.aureon_pharaoh_rounds where round_id=p_round_id;
  if found then
    if v_existing.user_id<>p_user_id then raise exception 'round id belongs to another player'; end if;
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object('round_id',v_existing.round_id,'balance',v_balance,
      'win_amount',v_existing.win_amount,'outcome',v_existing.outcome,'replayed',true);
  end if;

  select free_spin_balance,withdrawable_balance into v_free,v_own
    from public.demo_credit_accounts where user_id=p_user_id for update;
  if not found then raise exception 'player credit account is missing'; end if;

  select * into v_existing from public.aureon_pharaoh_rounds where round_id=p_round_id;
  if found then
    if v_existing.user_id<>p_user_id then raise exception 'round id belongs to another player'; end if;
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object('round_id',v_existing.round_id,'balance',v_balance,
      'win_amount',v_existing.win_amount,'outcome',v_existing.outcome,'replayed',true);
  end if;

  if v_free+v_own<p_stake then raise exception 'insufficient credits'; end if;
  select coalesce(sum(credits_requested),0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id=p_user_id and status in ('pending','approved','paid');
  v_free_stake:=least(v_free,p_stake);
  v_own_stake:=p_stake-v_free_stake;
  if v_own_stake>greatest(v_own-v_reserved,0) then raise exception 'insufficient unreserved player-owned AUC'; end if;

  insert into public.aureon_pharaoh_rounds(round_id,user_id,stake,win_amount,outcome)
  values(p_round_id,p_user_id,p_stake,p_win_amount,p_outcome) returning * into v_round;
  insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
  values(p_user_id,'game_debit',-p_stake,'AUREON PHARAOH paid spin; FREE SPIN consumed first');
  if p_win_amount>0 then
    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_win',p_win_amount,'AUREON PHARAOH server-settled winnings; credited to player-owned AUC');
  end if;
  update public.demo_credit_accounts set
    free_spin_balance=free_spin_balance-v_free_stake,
    withdrawable_balance=withdrawable_balance-v_own_stake+p_win_amount,
    balance=free_spin_balance-v_free_stake+withdrawable_balance-v_own_stake+p_win_amount,
    updated_at=pg_catalog.now()
  where user_id=p_user_id returning balance into v_balance;
  update public.player_game_state set
    state=pg_catalog.jsonb_set(coalesce(state,'{}'::jsonb),'{balance}',pg_catalog.to_jsonb(v_balance),true),
    updated_at=pg_catalog.now() where user_id=p_user_id;
  update public.aureon_pharaoh_jackpot_pools
     set amount=amount+(p_stake::numeric*0.01),updated_at=pg_catalog.now()
   where level_id='sand';
  return pg_catalog.jsonb_build_object('round_id',v_round.round_id,'balance',v_balance,
    'win_amount',v_round.win_amount,'outcome',v_round.outcome,'replayed',false);
end;
$$;

create or replace function public.claim_aureon_pharaoh_jackpot(p_user_id uuid,p_round_id uuid,p_selected_indices integer[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.aureon_pharaoh_rounds%rowtype; v_deck jsonb;
  v_a text; v_b text; v_c text; v_level text; v_award bigint:=0; v_balance bigint; v_pool numeric;
begin
  if p_user_id is null or p_round_id is null or p_selected_indices is null
     or pg_catalog.array_length(p_selected_indices,1)<>3
     or (select count(distinct x) from pg_catalog.unnest(p_selected_indices) x)<>3
     or exists(select 1 from pg_catalog.unnest(p_selected_indices) x where x<0 or x>11) then
    raise exception 'invalid pharaoh jackpot selection';
  end if;
  select * into v_round from public.aureon_pharaoh_rounds
   where round_id=p_round_id and user_id=p_user_id for update;
  if not found then raise exception 'pharaoh round not found'; end if;
  if v_round.jackpot_claimed then
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object('awarded',false,'amount',0,'balance',v_balance,'replayed',true);
  end if;
  v_deck:=v_round.outcome #> '{jackpot,deck}';
  if pg_catalog.jsonb_typeof(v_deck) is distinct from 'array' or pg_catalog.jsonb_array_length(v_deck)<>12 then
    raise exception 'no jackpot bonus for this round';
  end if;
  v_a:=v_deck->>p_selected_indices[1];v_b:=v_deck->>p_selected_indices[2];v_c:=v_deck->>p_selected_indices[3];
  update public.aureon_pharaoh_rounds set jackpot_claimed=true where round_id=p_round_id;
  if v_a is distinct from v_b or v_b is distinct from v_c then
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object('awarded',false,'amount',0,'balance',v_balance,'replayed',false);
  end if;
  v_level:=v_a;
  select amount into v_pool from public.aureon_pharaoh_jackpot_pools where level_id=v_level for update;
  if not found then raise exception 'invalid jackpot level'; end if;
  v_award:=pg_catalog.floor(v_pool)::bigint;
  if v_award>0 then
    update public.aureon_pharaoh_jackpot_pools set amount=amount-v_award,updated_at=pg_catalog.now() where level_id=v_level;
    update public.demo_credit_accounts set withdrawable_balance=withdrawable_balance+v_award,
      balance=balance+v_award,updated_at=pg_catalog.now() where user_id=p_user_id returning balance into v_balance;
    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_win',v_award,'AUREON PHARAOH jackpot payout: '||v_level);
  else
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
  end if;
  return pg_catalog.jsonb_build_object('awarded',v_award>0,'amount',v_award,'level',v_level,'balance',v_balance,'replayed',false);
end;
$$;

create or replace function public.claim_aureon_pharaoh_pyramid(p_user_id uuid,p_round_id uuid,p_card_index integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.aureon_pharaoh_rounds%rowtype; v_pyramid jsonb; v_treasure integer;
  v_prizes jsonb; v_award bigint:=0; v_balance bigint;
begin
  if p_user_id is null or p_round_id is null or p_card_index not between 0 and 2 then
    raise exception 'invalid pharaoh pyramid selection';
  end if;
  select * into v_round from public.aureon_pharaoh_rounds
   where round_id=p_round_id and user_id=p_user_id for update;
  if not found then raise exception 'pharaoh round not found'; end if;
  if v_round.pyramid_claimed then
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object('awarded',false,'amount',0,'balance',v_balance,'replayed',true);
  end if;
  v_pyramid:=v_round.outcome->'pyramid';v_prizes:=v_pyramid->'prizes';
  v_treasure:=(v_pyramid->>'treasureIndex')::integer;
  if pg_catalog.jsonb_typeof(v_prizes) is distinct from 'array' or pg_catalog.jsonb_array_length(v_prizes)<>3
     or v_treasure not between 0 and 2 then raise exception 'no pyramid bonus for this round'; end if;
  update public.aureon_pharaoh_rounds set pyramid_claimed=true where round_id=p_round_id;
  if p_card_index=v_treasure then
    v_award:=(v_prizes->>p_card_index)::bigint;
    update public.demo_credit_accounts set withdrawable_balance=withdrawable_balance+v_award,
      balance=balance+v_award,updated_at=pg_catalog.now() where user_id=p_user_id returning balance into v_balance;
    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_win',v_award,'AUREON PHARAOH pyramid bonus');
  else
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
  end if;
  return pg_catalog.jsonb_build_object('awarded',v_award>0,'amount',v_award,'balance',v_balance,'replayed',false);
end;
$$;

revoke all on function public.settle_aureon_pharaoh_round(uuid,uuid,bigint,bigint,jsonb) from public,anon,authenticated;
revoke all on function public.claim_aureon_pharaoh_jackpot(uuid,uuid,integer[]) from public,anon,authenticated;
revoke all on function public.claim_aureon_pharaoh_pyramid(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.settle_aureon_pharaoh_round(uuid,uuid,bigint,bigint,jsonb) to service_role;
grant execute on function public.claim_aureon_pharaoh_jackpot(uuid,uuid,integer[]) to service_role;
grant execute on function public.claim_aureon_pharaoh_pyramid(uuid,uuid,integer) to service_role;

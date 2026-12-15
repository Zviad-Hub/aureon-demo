-- Make Pharaoh bonus claims safely replayable after a lost client response.
alter table public.aureon_pharaoh_rounds
  add column if not exists jackpot_award_amount bigint not null default 0 check (jackpot_award_amount >= 0),
  add column if not exists jackpot_award_level text,
  add column if not exists pyramid_award_amount bigint not null default 0 check (pyramid_award_amount >= 0);

create or replace function public.claim_aureon_pharaoh_jackpot(
  p_user_id uuid,p_round_id uuid,p_selected_indices integer[]
)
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
    return pg_catalog.jsonb_build_object('awarded',v_round.jackpot_award_amount>0,
      'amount',v_round.jackpot_award_amount,'level',v_round.jackpot_award_level,'balance',v_balance,'replayed',true);
  end if;
  v_deck:=v_round.outcome #> '{jackpot,deck}';
  if pg_catalog.jsonb_typeof(v_deck) is distinct from 'array' or pg_catalog.jsonb_array_length(v_deck)<>12 then
    raise exception 'no jackpot bonus for this round';
  end if;
  v_a:=v_deck->>p_selected_indices[1];v_b:=v_deck->>p_selected_indices[2];v_c:=v_deck->>p_selected_indices[3];
  if v_a is distinct from v_b or v_b is distinct from v_c then
    update public.aureon_pharaoh_rounds set jackpot_claimed=true,jackpot_award_amount=0,jackpot_award_level=null
     where round_id=p_round_id;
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
  update public.aureon_pharaoh_rounds set jackpot_claimed=true,jackpot_award_amount=v_award,jackpot_award_level=v_level
   where round_id=p_round_id;
  return pg_catalog.jsonb_build_object('awarded',v_award>0,'amount',v_award,'level',v_level,'balance',v_balance,'replayed',false);
end;
$$;

create or replace function public.claim_aureon_pharaoh_pyramid(
  p_user_id uuid,p_round_id uuid,p_card_index integer
)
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
    return pg_catalog.jsonb_build_object('awarded',v_round.pyramid_award_amount>0,
      'amount',v_round.pyramid_award_amount,'balance',v_balance,'replayed',true);
  end if;
  v_pyramid:=v_round.outcome->'pyramid';v_prizes:=v_pyramid->'prizes';
  v_treasure:=(v_pyramid->>'treasureIndex')::integer;
  if pg_catalog.jsonb_typeof(v_prizes) is distinct from 'array' or pg_catalog.jsonb_array_length(v_prizes)<>3
     or v_treasure not between 0 and 2 then raise exception 'no pyramid bonus for this round'; end if;
  if p_card_index=v_treasure then
    v_award:=(v_prizes->>p_card_index)::bigint;
    update public.demo_credit_accounts set withdrawable_balance=withdrawable_balance+v_award,
      balance=balance+v_award,updated_at=pg_catalog.now() where user_id=p_user_id returning balance into v_balance;
    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_win',v_award,'AUREON PHARAOH pyramid bonus');
  else
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
  end if;
  update public.aureon_pharaoh_rounds set pyramid_claimed=true,pyramid_award_amount=v_award where round_id=p_round_id;
  return pg_catalog.jsonb_build_object('awarded',v_award>0,'amount',v_award,'balance',v_balance,'replayed',false);
end;
$$;

revoke all on function public.claim_aureon_pharaoh_jackpot(uuid,uuid,integer[]) from public,anon,authenticated;
revoke all on function public.claim_aureon_pharaoh_pyramid(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.claim_aureon_pharaoh_jackpot(uuid,uuid,integer[]) to service_role;
grant execute on function public.claim_aureon_pharaoh_pyramid(uuid,uuid,integer) to service_role;

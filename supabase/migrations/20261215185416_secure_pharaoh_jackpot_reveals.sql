-- Protect the server-generated PHARAOH jackpot deck from client inspection.
drop policy if exists "Players can read own Pharaoh rounds" on public.aureon_pharaoh_rounds;
revoke all on public.aureon_pharaoh_rounds from anon, authenticated;

alter table public.aureon_pharaoh_rounds
  add column if not exists jackpot_revealed_indices integer[] not null default '{}',
  add column if not exists jackpot_revealed_symbols text[] not null default '{}';

drop function if exists public.claim_aureon_pharaoh_jackpot(uuid,uuid,integer[]);

create or replace function public.reveal_aureon_pharaoh_jackpot_card(
  p_user_id uuid,p_round_id uuid,p_card_index integer
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.aureon_pharaoh_rounds%rowtype;
  v_deck jsonb; v_symbol text; v_indices integer[]; v_symbols text[];
  v_count integer; v_award bigint:=0; v_level text; v_pool numeric;
  v_balance bigint; v_position integer;
begin
  if p_user_id is null or p_round_id is null or p_card_index not between 0 and 11 then
    raise exception 'invalid pharaoh jackpot card';
  end if;
  select * into v_round from public.aureon_pharaoh_rounds
   where round_id=p_round_id and user_id=p_user_id for update;
  if not found then raise exception 'pharaoh round not found'; end if;

  v_position:=pg_catalog.array_position(v_round.jackpot_revealed_indices,p_card_index);
  if v_position is not null then
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object(
      'symbol',v_round.jackpot_revealed_symbols[v_position],
      'revealedCount',pg_catalog.cardinality(v_round.jackpot_revealed_indices),
      'complete',v_round.jackpot_claimed,
      'awarded',v_round.jackpot_award_amount>0,
      'amount',v_round.jackpot_award_amount,
      'level',v_round.jackpot_award_level,
      'balance',v_balance,'replayed',true
    );
  end if;
  if v_round.jackpot_claimed then raise exception 'jackpot selection is already complete'; end if;

  v_deck:=v_round.outcome #> '{jackpot,deck}';
  if pg_catalog.jsonb_typeof(v_deck) is distinct from 'array'
     or pg_catalog.jsonb_array_length(v_deck)<>12 then
    raise exception 'no jackpot bonus for this round';
  end if;
  v_symbol:=v_deck->>p_card_index;
  if v_symbol not in ('sand','silver','gold','pharaoh') then raise exception 'invalid jackpot card'; end if;

  v_indices:=pg_catalog.array_append(v_round.jackpot_revealed_indices,p_card_index);
  v_symbols:=pg_catalog.array_append(v_round.jackpot_revealed_symbols,v_symbol);
  v_count:=pg_catalog.cardinality(v_indices);

  if v_count<3 then
    update public.aureon_pharaoh_rounds
       set jackpot_revealed_indices=v_indices,jackpot_revealed_symbols=v_symbols
     where round_id=p_round_id;
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    return pg_catalog.jsonb_build_object(
      'symbol',v_symbol,'revealedCount',v_count,'complete',false,
      'awarded',false,'amount',0,'balance',v_balance,'replayed',false
    );
  end if;

  if v_symbols[1]=v_symbols[2] and v_symbols[2]=v_symbols[3] then
    v_level:=v_symbols[1];
    select amount into v_pool from public.aureon_pharaoh_jackpot_pools
     where level_id=v_level for update;
    if not found then raise exception 'invalid jackpot level'; end if;
    v_award:=pg_catalog.floor(v_pool)::bigint;
    if v_award>0 then
      update public.aureon_pharaoh_jackpot_pools
         set amount=amount-v_award,updated_at=pg_catalog.now()
       where level_id=v_level;
      update public.demo_credit_accounts
         set withdrawable_balance=withdrawable_balance+v_award,
             balance=balance+v_award,updated_at=pg_catalog.now()
       where user_id=p_user_id returning balance into v_balance;
      insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
      values(p_user_id,'game_win',v_award,'AUREON PHARAOH jackpot payout: '||v_level);
    else
      select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
    end if;
  else
    select balance into v_balance from public.demo_credit_accounts where user_id=p_user_id;
  end if;

  update public.aureon_pharaoh_rounds
     set jackpot_revealed_indices=v_indices,
         jackpot_revealed_symbols=v_symbols,
         jackpot_claimed=true,
         jackpot_award_amount=v_award,
         jackpot_award_level=v_level
   where round_id=p_round_id;

  return pg_catalog.jsonb_build_object(
    'symbol',v_symbol,'revealedCount',v_count,'complete',true,
    'awarded',v_award>0,'amount',v_award,'level',v_level,
    'balance',v_balance,'replayed',false
  );
end;
$$;

revoke all on function public.reveal_aureon_pharaoh_jackpot_card(uuid,uuid,integer)
  from public,anon,authenticated;
grant execute on function public.reveal_aureon_pharaoh_jackpot_card(uuid,uuid,integer)
  to service_role;

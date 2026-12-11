-- Split non-withdrawable registration FREE SPIN from player-owned AUC.
-- Backfill is ledger-replayed and aborts if it cannot reconcile exactly to the
-- existing aggregate balance. No player balance is silently changed.
alter table public.demo_credit_accounts
  add column if not exists free_spin_balance bigint not null default 0,
  add column if not exists withdrawable_balance bigint not null default 0;

do $$
declare
  a record;
  l record;
  v_free bigint;
  v_own bigint;
  v_debit bigint;
  v_take bigint;
begin
  for a in
    select user_id, balance
      from public.demo_credit_accounts
     order by user_id
     for update
  loop
    v_free := 0;
    v_own := 0;
    for l in
      select entry_type, amount
        from public.demo_credit_ledger
       where user_id = a.user_id
       order by created_at, id
    loop
      if l.entry_type = 'welcome_gift' then
        v_free := v_free + l.amount;
      elsif l.entry_type = 'game_debit' then
        v_debit := greatest(-l.amount, 0);
        v_take := least(v_free, v_debit);
        v_free := v_free - v_take;
        v_debit := v_debit - v_take;
        v_own := v_own - v_debit;
      elsif l.entry_type in ('testnet_credit', 'admin_adjustment', 'game_win', 'treasure_win') then
        v_own := v_own + l.amount;
      else
        raise exception 'Unknown AUREON ledger type %, user %; migration stopped safely',
          l.entry_type, a.user_id;
      end if;
      if v_free < 0 or v_own < 0 then
        raise exception 'Ledger replay produced a negative bucket for user %; migration stopped safely', a.user_id;
      end if;
    end loop;

    if v_free + v_own <> a.balance then
      raise exception 'Ledger replay mismatch for user %: buckets %, account balance %; migration stopped safely',
        a.user_id, v_free + v_own, a.balance;
    end if;

    update public.demo_credit_accounts
       set free_spin_balance = v_free,
           withdrawable_balance = v_own,
           updated_at = pg_catalog.now()
     where user_id = a.user_id;
  end loop;
end;
$$;

alter table public.demo_credit_accounts
  add constraint demo_credit_accounts_free_spin_nonnegative check (free_spin_balance >= 0),
  add constraint demo_credit_accounts_withdrawable_nonnegative check (withdrawable_balance >= 0),
  add constraint demo_credit_accounts_total_matches_buckets check (balance = free_spin_balance + withdrawable_balance);

-- New registrations receive 500 FREE SPIN credits, not withdrawable AUC.
create or replace function public.handle_new_aureon_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.player_game_state (user_id, state, updated_at)
  values (new.id, pg_catalog.jsonb_build_object('balance', 500), pg_catalog.now())
  on conflict (user_id) do nothing;

  insert into public.demo_credit_accounts
    (user_id, balance, free_spin_balance, withdrawable_balance, updated_at)
  values (new.id, 500, 500, 0, pg_catalog.now())
  on conflict (user_id) do nothing;

  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, description)
  values
    (new.id, 'welcome_gift', 500, 'One-time registration FREE SPIN credits');
  return new;
end;
$$;

-- Verified deposits always increase the player's own withdrawable AUC bucket.
create or replace function public.credit_verified_sepolia_demo(
  p_user_id uuid, p_tx_hash text, p_credit_amount bigint, p_block_number bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_balance bigint;
  game_rows integer;
begin
  if p_user_id is null then raise exception 'user_id is required'; end if;
  if p_tx_hash is null or p_tx_hash !~ '^0x[a-fA-F0-9]{64}$' then raise exception 'invalid transaction hash'; end if;
  if p_credit_amount is null or p_credit_amount <= 0 then raise exception 'credit amount must be positive'; end if;
  if p_block_number is null or p_block_number <= 0 then raise exception 'invalid block number'; end if;

  insert into public.demo_credit_accounts (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, network, reference_hash, block_number, description)
  values
    (p_user_id, 'testnet_credit', p_credit_amount, 'sepolia',
     pg_catalog.lower(p_tx_hash), p_block_number, 'Verified Sepolia testnet transfer');

  update public.demo_credit_accounts
     set balance = balance + p_credit_amount,
         withdrawable_balance = withdrawable_balance + p_credit_amount,
         updated_at = pg_catalog.now()
   where user_id = p_user_id
   returning balance into new_balance;

  insert into public.demo_game_balance_syncs (reference_hash, user_id, amount)
  values (pg_catalog.lower(p_tx_hash), p_user_id, p_credit_amount)
  on conflict (reference_hash) do nothing;

  update public.player_game_state
     set state = pg_catalog.jsonb_set(
           coalesce(state, '{}'::jsonb), '{balance}',
           pg_catalog.to_jsonb(coalesce(nullif(state->>'balance', '')::numeric, 0) + p_credit_amount), true
         ),
         updated_at = pg_catalog.now()
   where user_id = p_user_id;
  get diagnostics game_rows = row_count;
  if game_rows <> 1 then raise exception 'player game state missing; deposit credit rolled back'; end if;
  return new_balance;
end;
$$;

-- Bets consume FREE SPIN first; any remaining stake consumes own AUC.
-- Every game win is credited to the player's own withdrawable AUC bucket.
create or replace function public.settle_aureon_game_round(
  p_user_id uuid, p_round_id uuid, p_stake bigint, p_win_amount bigint, p_outcome jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free bigint;
  v_own bigint;
  v_balance bigint;
  v_free_stake bigint;
  v_own_stake bigint;
  v_reserved numeric := 0;
  v_existing public.aureon_game_rounds%rowtype;
  v_round public.aureon_game_rounds%rowtype;
begin
  if p_user_id is null or p_round_id is null then raise exception 'invalid game round identity'; end if;
  if p_stake not in (5, 10, 20, 25, 50, 100, 250, 500, 1000) then raise exception 'invalid stake'; end if;
  if p_win_amount is null or p_win_amount < 0 or p_win_amount > p_stake * 32 then raise exception 'invalid win amount'; end if;
  if p_outcome is null
     or pg_catalog.jsonb_typeof(p_outcome->'grid') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'grid') <> 3
     or pg_catalog.jsonb_typeof(p_outcome->'selectedLines') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_outcome->'selectedLines') < 1
     or pg_catalog.jsonb_array_length(p_outcome->'selectedLines') > 3 then
    raise exception 'invalid game outcome';
  end if;

  select * into v_existing from public.aureon_game_rounds where round_id = p_round_id;
  if found then
    if v_existing.user_id <> p_user_id then raise exception 'round id belongs to another player'; end if;
    select balance into v_balance from public.demo_credit_accounts where user_id = p_user_id;
    return pg_catalog.jsonb_build_object(
      'round_id', v_existing.round_id, 'balance', v_balance,
      'win_amount', v_existing.win_amount, 'outcome', v_existing.outcome, 'replayed', true
    );
  end if;

  select free_spin_balance, withdrawable_balance
    into v_free, v_own
    from public.demo_credit_accounts
   where user_id = p_user_id
   for update;
  if not found then raise exception 'player credit account is missing'; end if;
  if v_free + v_own < p_stake then raise exception 'insufficient credits'; end if;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id and status in ('pending','approved','paid');

  v_free_stake := least(v_free, p_stake);
  v_own_stake := p_stake - v_free_stake;
  if v_own_stake > greatest(v_own - v_reserved, 0) then
    raise exception 'insufficient unreserved player-owned AUC';
  end if;

  insert into public.aureon_game_rounds (round_id, user_id, stake, win_amount, outcome)
  values (p_round_id, p_user_id, p_stake, p_win_amount, p_outcome)
  returning * into v_round;

  insert into public.demo_credit_ledger (user_id, entry_type, amount, description)
  values (p_user_id, 'game_debit', -p_stake, 'Server-settled AUREON game stake; FREE SPIN consumed first');

  if p_win_amount > 0 then
    insert into public.demo_credit_ledger (user_id, entry_type, amount, description)
    values (p_user_id, 'game_win', p_win_amount, 'AUREON game winnings credited to player-owned AUC');
  end if;

  update public.demo_credit_accounts
     set free_spin_balance = free_spin_balance - v_free_stake,
         withdrawable_balance = withdrawable_balance - v_own_stake + p_win_amount,
         balance = free_spin_balance - v_free_stake + withdrawable_balance - v_own_stake + p_win_amount,
         updated_at = pg_catalog.now()
   where user_id = p_user_id
   returning balance into v_balance;

  update public.player_game_state
     set state = pg_catalog.jsonb_set(coalesce(state, '{}'::jsonb), '{balance}', pg_catalog.to_jsonb(v_balance), true),
         updated_at = pg_catalog.now()
   where user_id = p_user_id;

  return pg_catalog.jsonb_build_object(
    'round_id', v_round.round_id, 'balance', v_balance,
    'win_amount', v_round.win_amount, 'outcome', v_round.outcome, 'replayed', false
  );
end;
$$;

-- Treasure rewards are game winnings: they belong to the player and are withdrawable.
create or replace function public.claim_aureon_treasure(
  p_user_id uuid, p_claim_id uuid, p_chest_index integer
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

  select * into v_existing from public.aureon_treasure_claims where claim_id = p_claim_id;
  if found then
    if v_existing.user_id <> p_user_id or v_existing.chest_index <> p_chest_index then
      raise exception 'claim id belongs to another request';
    end if;
    select balance into v_balance from public.demo_credit_accounts where user_id = p_user_id;
    return pg_catalog.jsonb_build_object(
      'claim_id', v_existing.claim_id, 'reward_amount', v_existing.reward_amount,
      'balance', v_balance, 'replayed', true
    );
  end if;

  select balance into v_balance from public.demo_credit_accounts where user_id = p_user_id for update;
  if not found then raise exception 'player credit account is missing'; end if;

  select max(c.created_at) into v_last_claim_at
    from public.aureon_treasure_claims c where c.user_id = p_user_id;
  select count(*), (array_agg(r.round_id order by r.created_at desc))[1],
         (array_agg(r.stake order by r.created_at desc))[1]
    into v_wins, v_source_round_id, v_stake
    from public.aureon_game_rounds r
   where r.user_id = p_user_id and r.win_amount > 0
     and (v_last_claim_at is null or r.created_at > v_last_claim_at);
  if coalesce(v_wins, 0) < 8 or v_source_round_id is null then
    raise exception 'treasure is not ready: eight winning rounds are required';
  end if;

  v_reward := case p_chest_index
    when 0 then v_stake
    when 1 then pg_catalog.ceil(v_stake::numeric * 1.5)::bigint
    when 2 then v_stake * 2
  end;

  insert into public.aureon_treasure_claims (claim_id, user_id, chest_index, reward_amount, source_round_id)
  values (p_claim_id, p_user_id, p_chest_index, v_reward, v_source_round_id);

  insert into public.demo_credit_ledger (user_id, entry_type, amount, description)
  values (p_user_id, 'treasure_win', v_reward, 'Server-authoritative AUREON treasure reward credited to player-owned AUC');

  update public.demo_credit_accounts
     set balance = balance + v_reward,
         withdrawable_balance = withdrawable_balance + v_reward,
         updated_at = pg_catalog.now()
   where user_id = p_user_id
   returning balance into v_balance;

  update public.player_game_state
     set state = pg_catalog.jsonb_set(coalesce(state, '{}'::jsonb), '{balance}', pg_catalog.to_jsonb(v_balance), true),
         updated_at = pg_catalog.now()
   where user_id = p_user_id;
  get diagnostics v_game_rows = row_count;
  if v_game_rows <> 1 then raise exception 'player game state missing; treasure credit rolled back'; end if;

  return pg_catalog.jsonb_build_object(
    'claim_id', p_claim_id, 'reward_amount', v_reward, 'balance', v_balance, 'replayed', false
  );
end;
$$;

-- One unified withdrawal balance. Existing legacy requests of either type continue
-- to reserve funds until their status is terminal; they are not deleted or rewritten.
alter table public.aureon_withdrawal_requests
  drop constraint aureon_withdrawal_requests_request_type_check;
alter table public.aureon_withdrawal_requests
  add constraint aureon_withdrawal_requests_request_type_check
  check (request_type = any (array['deposit_refund','game_winnings','balance']));

create or replace function public.get_aureon_withdrawal_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_wallet_verified boolean := false;
  v_free bigint := 0;
  v_own bigint := 0;
  v_reserved numeric := 0;
begin
  if p_user_id is null then raise exception 'user_id is required'; end if;

  select wallet_address, (verified_at is not null)
    into v_wallet, v_wallet_verified
    from public.user_wallet_links where user_id = p_user_id;

  select free_spin_balance, withdrawable_balance
    into v_free, v_own
    from public.demo_credit_accounts where user_id = p_user_id;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id and status in ('pending','approved','paid');

  return pg_catalog.jsonb_build_object(
    'wallet_verified', coalesce(v_wallet_verified, false),
    'wallet_address', v_wallet,
    'free_spin', pg_catalog.jsonb_build_object('balance', coalesce(v_free,0), 'withdrawable', false),
    'withdrawable', pg_catalog.jsonb_build_object(
      'balance', coalesce(v_own,0),
      'reserved', v_reserved,
      'available', greatest(coalesce(v_own,0) - v_reserved, 0)
    ),
    'asset', 'DEMO_AUC',
    'payouts_enabled', false,
    'note', 'DEMO_AUC is a test credit only and is not cash or an on-chain redeemable asset.'
  );
end;
$$;

create or replace function public.create_aureon_withdrawal_request(
  p_user_id uuid, p_request_type text, p_credits bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet text;
  v_own bigint := 0;
  v_reserved numeric := 0;
  v_fee numeric;
  v_net numeric;
  v_request_id uuid;
begin
  if p_user_id is null then raise exception 'invalid withdrawal request'; end if;
  if p_credits is null or p_credits < 1 then raise exception 'amount must be at least 1 AUC'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':balance', 0));

  select wallet_address into v_wallet
    from public.user_wallet_links
   where user_id = p_user_id and verified_at is not null;
  if v_wallet is null then raise exception 'verified wallet is not linked'; end if;

  select withdrawable_balance into v_own
    from public.demo_credit_accounts where user_id = p_user_id for update;
  if not found then raise exception 'player credit account is missing'; end if;

  select coalesce(sum(credits_requested), 0) into v_reserved
    from public.aureon_withdrawal_requests
   where user_id = p_user_id and status in ('pending','approved','paid');

  if p_credits > greatest(v_own - v_reserved, 0) then
    raise exception 'requested amount exceeds available player-owned AUC';
  end if;

  v_fee := greatest(0.01, round(p_credits::numeric * 0.01, 2));
  v_net := p_credits - v_fee;
  if v_net <= 0 then raise exception 'amount is too small after the 1 percent fee'; end if;

  insert into public.aureon_withdrawal_requests
    (user_id, request_type, credits_requested, fee_credits, credits_net, wallet_address)
  values
    (p_user_id, 'balance', p_credits, v_fee, v_net, v_wallet)
  returning id into v_request_id;

  return pg_catalog.jsonb_build_object(
    'request_id', v_request_id, 'request_type', 'balance',
    'credits_requested', p_credits, 'fee_credits', v_fee, 'credits_net', v_net,
    'wallet_address', v_wallet, 'network', 'sepolia',
    'status', 'pending', 'payout_sent', false
  );
end;
$$;

revoke all on function public.get_aureon_withdrawal_eligibility(uuid) from public, anon, authenticated;
grant execute on function public.get_aureon_withdrawal_eligibility(uuid) to service_role;
revoke all on function public.create_aureon_withdrawal_request(uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.create_aureon_withdrawal_request(uuid,text,bigint) to service_role;

-- Preserve the existing service-only invocation model for the server settlement and credit functions.
revoke all on function public.credit_verified_sepolia_demo(uuid,text,bigint,bigint) from public, anon, authenticated;
grant execute on function public.credit_verified_sepolia_demo(uuid,text,bigint,bigint) to service_role;
revoke all on function public.settle_aureon_game_round(uuid,uuid,bigint,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.settle_aureon_game_round(uuid,uuid,bigint,bigint,jsonb) to service_role;
revoke all on function public.claim_aureon_treasure(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.claim_aureon_treasure(uuid,uuid,integer) to service_role;

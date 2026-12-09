-- AUREON: 500-credit one-time welcome gift and unified demo game balance.
-- Existing player balances are preserved. Verified Sepolia deposits are also
-- applied to player_game_state so the game UI reflects the credited amount.

alter table public.demo_credit_ledger
  drop constraint if exists demo_credit_ledger_entry_type_check;

alter table public.demo_credit_ledger
  add constraint demo_credit_ledger_entry_type_check
  check (entry_type in ('welcome_gift','testnet_credit','game_debit','game_win','admin_adjustment'));

-- Track which verified deposits have already been reflected in the game balance.
create table if not exists public.demo_game_balance_syncs (
  reference_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null check (amount > 0),
  synced_at timestamptz not null default now()
);
revoke all on public.demo_game_balance_syncs from public, anon, authenticated;

-- One-time backfill: reflect already-credited Sepolia deposits in existing game balances.
with newly_synced as (
  insert into public.demo_game_balance_syncs (reference_hash, user_id, amount)
  select lower(reference_hash), user_id, amount
    from public.demo_credit_ledger
   where entry_type = 'testnet_credit'
     and reference_hash is not null
  on conflict (reference_hash) do nothing
  returning user_id, amount
), totals as (
  select user_id, sum(amount)::bigint as amount
    from newly_synced
   group by user_id
)
update public.player_game_state p
   set state = pg_catalog.jsonb_set(
         coalesce(p.state, '{}'::jsonb),
         '{balance}',
         pg_catalog.to_jsonb(
           coalesce(nullif(p.state->>'balance', '')::numeric, 0) + totals.amount
         ),
         true
       ),
       updated_at = pg_catalog.now()
  from totals
 where p.user_id = totals.user_id;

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

  insert into public.demo_credit_accounts (user_id, balance, updated_at)
  values (new.id, 500, pg_catalog.now())
  on conflict (user_id) do nothing;

  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, description)
  values
    (new.id, 'welcome_gift', 500, 'One-time new player welcome gift');

  return new;
end;
$$;

drop trigger if exists on_aureon_player_created on auth.users;
create trigger on_aureon_player_created
  after insert on auth.users
  for each row execute function public.handle_new_aureon_player();

create or replace function public.credit_verified_sepolia_demo(
  p_user_id uuid,
  p_tx_hash text,
  p_credit_amount bigint,
  p_block_number bigint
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
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;
  if p_tx_hash is null or p_tx_hash !~ '^0x[a-fA-F0-9]{64}$' then
    raise exception 'invalid transaction hash';
  end if;
  if p_credit_amount is null or p_credit_amount <= 0 then
    raise exception 'credit amount must be positive';
  end if;
  if p_block_number is null or p_block_number <= 0 then
    raise exception 'invalid block number';
  end if;

  insert into public.demo_credit_accounts (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  -- Unique tx hash protects against duplicate crediting.
  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, network, reference_hash, block_number, description)
  values
    (p_user_id, 'testnet_credit', p_credit_amount, 'sepolia',
     pg_catalog.lower(p_tx_hash), p_block_number, 'Verified Sepolia testnet transfer');

  update public.demo_credit_accounts
     set balance = balance + p_credit_amount,
         updated_at = pg_catalog.now()
   where user_id = p_user_id
   returning balance into new_balance;

  insert into public.demo_game_balance_syncs (reference_hash, user_id, amount)
  values (pg_catalog.lower(p_tx_hash), p_user_id, p_credit_amount)
  on conflict (reference_hash) do nothing;

  -- Keep the game balance in sync in the same database transaction.
  update public.player_game_state
     set state = pg_catalog.jsonb_set(
           coalesce(state, '{}'::jsonb),
           '{balance}',
           pg_catalog.to_jsonb(
             coalesce(nullif(state->>'balance', '')::numeric, 0) + p_credit_amount
           ),
           true
         ),
         updated_at = pg_catalog.now()
   where user_id = p_user_id;

  get diagnostics game_rows = row_count;
  if game_rows <> 1 then
    raise exception 'player game state missing; deposit credit rolled back';
  end if;

  return new_balance;
end;
$$;

revoke all on function public.credit_verified_sepolia_demo(uuid, text, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.credit_verified_sepolia_demo(uuid, text, bigint, bigint)
  to service_role;

revoke all on function public.handle_new_aureon_player() from public, anon, authenticated;

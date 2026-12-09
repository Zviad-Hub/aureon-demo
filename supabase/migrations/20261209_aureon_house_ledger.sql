-- AUREON: auditable HOUSE ledger for virtual DEMO_AUC game settlement.
-- This records platform-side demo-credit movements only. It is NOT real-money
-- revenue, a cash balance, or proof of assets held in a wallet.
-- Existing player balances and prior ledger entries are left untouched.

create table if not exists public.aureon_house_ledger (
  id uuid primary key default gen_random_uuid(),
  source_player_ledger_id uuid not null unique
    references public.demo_credit_ledger(id) on delete restrict,
  player_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (
    event_type in ('game_stake_collected', 'game_win_paid')
  ),
  asset_code text not null default 'DEMO_AUC' check (asset_code = 'DEMO_AUC'),
  direction text not null check (direction in ('IN', 'OUT')),
  amount bigint not null check (amount > 0),
  reference_hash text,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists aureon_house_ledger_created_idx
  on public.aureon_house_ledger (created_at desc);
create index if not exists aureon_house_ledger_player_created_idx
  on public.aureon_house_ledger (player_id, created_at desc);

alter table public.aureon_house_ledger enable row level security;

-- No browser/client writes or reads. Finance reporting is restricted to
-- trusted server/admin access; SQL Editor owners can inspect the table.
revoke all on public.aureon_house_ledger from public, anon, authenticated;
grant select on public.aureon_house_ledger to service_role;

create or replace function public.record_aureon_house_game_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.entry_type = 'game_debit' and new.amount < 0 then
    insert into public.aureon_house_ledger (
      source_player_ledger_id, player_id, event_type,
      asset_code, direction, amount, reference_hash, description
    ) values (
      new.id, new.user_id, 'game_stake_collected',
      'DEMO_AUC', 'IN', abs(new.amount), new.reference_hash,
      'Virtual game stake received by AUREON house'
    )
    on conflict (source_player_ledger_id) do nothing;
  elsif new.entry_type = 'game_win' and new.amount > 0 then
    insert into public.aureon_house_ledger (
      source_player_ledger_id, player_id, event_type,
      asset_code, direction, amount, reference_hash, description
    ) values (
      new.id, new.user_id, 'game_win_paid',
      'DEMO_AUC', 'OUT', new.amount, new.reference_hash,
      'Virtual game winnings paid by AUREON house'
    )
    on conflict (source_player_ledger_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.record_aureon_house_game_entry()
  from public, anon, authenticated;

drop trigger if exists aureon_house_ledger_after_player_entry
  on public.demo_credit_ledger;

create trigger aureon_house_ledger_after_player_entry
  after insert on public.demo_credit_ledger
  for each row execute function public.record_aureon_house_game_entry();

-- Read-only summary: positive net means the house retained more demo credits
-- from stakes than it paid back as demo winnings. This is not cash/revenue.
create or replace view public.aureon_house_demo_summary as
select
  coalesce(sum(case when direction = 'IN' then amount else 0 end), 0)::bigint
    as total_demo_stakes_received,
  coalesce(sum(case when direction = 'OUT' then amount else 0 end), 0)::bigint
    as total_demo_winnings_paid,
  (
    coalesce(sum(case when direction = 'IN' then amount else 0 end), 0)
    - coalesce(sum(case when direction = 'OUT' then amount else 0 end), 0)
  )::bigint as net_demo_house_balance,
  count(*)::bigint as recorded_game_movements
from public.aureon_house_ledger;

revoke all on public.aureon_house_demo_summary from public, anon, authenticated;
grant select on public.aureon_house_demo_summary to service_role;

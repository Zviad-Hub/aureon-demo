-- AUREON asset registry foundation.
-- Safe metadata only: does not create/mint a blockchain token and does not alter
-- existing player balances, demo_credit_accounts, demo_credit_ledger or game state.

create table if not exists public.aureon_asset_registry (
  asset_code text primary key,
  display_name text not null,
  ticker text,
  asset_kind text not null check (asset_kind in ('demo', 'onchain')),
  status text not null check (status in ('active_demo', 'planned', 'deployed', 'retired')),
  network_family text,
  chain_id bigint,
  contract_address text,
  decimals smallint,
  is_transferable boolean not null default false,
  is_redeemable boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aureon_asset_registry_chain_contract_pair
    check (
      (asset_kind = 'demo' and chain_id is null and contract_address is null)
      or
      (asset_kind = 'onchain' and (
        (chain_id is null and contract_address is null)
        or
        (chain_id > 0 and contract_address ~ '^0x[a-fA-F0-9]{40}$')
      ))
    ),
  constraint aureon_asset_registry_decimals_range
    check (decimals is null or decimals between 0 and 36)
);

insert into public.aureon_asset_registry
  (asset_code, display_name, ticker, asset_kind, status, network_family,
   chain_id, contract_address, decimals, is_transferable, is_redeemable, notes)
values
  ('DEMO_AUC', 'AUREON Demo Credits', 'AUC', 'demo', 'active_demo',
   'internal', null, null, 0, false, false,
   'Existing non-redeemable demo balance. Not a blockchain token.'),
  ('AUC', 'Aureon Coin', 'AUC', 'onchain', 'planned',
   'EVM', null, null, 18, false, false,
   'Future token design record only. No contract deployed; supply and network TBD.')
on conflict (asset_code) do update set
  display_name = excluded.display_name,
  ticker = excluded.ticker,
  asset_kind = excluded.asset_kind,
  status = excluded.status,
  network_family = excluded.network_family,
  decimals = excluded.decimals,
  is_transferable = excluded.is_transferable,
  is_redeemable = excluded.is_redeemable,
  notes = excluded.notes,
  updated_at = now();

alter table public.aureon_asset_registry enable row level security;
drop policy if exists "AUREON asset registry is readable" on public.aureon_asset_registry;
create policy "AUREON asset registry is readable"
  on public.aureon_asset_registry for select
  to anon, authenticated using (true);

revoke all on public.aureon_asset_registry from public;
grant select on public.aureon_asset_registry to anon, authenticated;
revoke insert, update, delete on public.aureon_asset_registry from anon, authenticated;
grant all on public.aureon_asset_registry to service_role;

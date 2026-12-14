-- AUREON AUC finance projection foundation.
-- This migration does NOT deploy a token, enable payouts, or alter DEMO_AUC.
-- No chain/token deployment is registered until independently verified.

begin;

create schema if not exists aureon_finance;
revoke all on schema aureon_finance from public, anon, authenticated;
grant usage on schema aureon_finance to service_role;

create table if not exists aureon_finance.chain_registry (
  id uuid primary key default gen_random_uuid(),
  chain_id bigint not null check (chain_id > 0),
  token_address text not null check (token_address ~ '^0x[0-9a-fA-F]{40}$'),
  token_decimals smallint not null check (token_decimals between 0 and 36),
  vault_address text not null check (vault_address ~ '^0x[0-9a-fA-F]{40}$'),
  expected_total_supply numeric(78,0) not null check (expected_total_supply > 0),
  registry_version integer not null check (registry_version > 0),
  deployment_state text not null check (deployment_state in ('verified_testnet','verified_mainnet','retired')),
  deployment_tx_hash text not null check (deployment_tx_hash ~ '^0x[0-9a-fA-F]{64}$'),
  verified_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (chain_id, token_address),
  unique (chain_id, registry_version)
);

create table if not exists aureon_finance.financial_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (length(btrim(idempotency_key)) between 8 and 200),
  event_type text not null check (event_type in (
    'token_transfer','vault_deposit','vault_release','segment_allocation',
    'segment_reallocation','game_liability_created','player_claim_paid',
    'jackpot_earmarked','jackpot_paid','company_allocation','withdrawal_paid',
    'reconciliation_adjustment','correction'
  )),
  lifecycle_state text not null check (lifecycle_state in ('observed','finalized','reorged','disputed')),
  chain_id bigint not null check (chain_id > 0),
  token_address text not null check (token_address ~ '^0x[0-9a-fA-F]{40}$'),
  from_address text check (from_address is null or from_address ~ '^0x[0-9a-fA-F]{40}$'),
  to_address text check (to_address is null or to_address ~ '^0x[0-9a-fA-F]{40}$'),
  amount_base_units numeric(78,0) not null check (amount_base_units >= 0),
  domain_reference text,
  policy_version text,
  block_number bigint check (block_number is null or block_number >= 0),
  block_hash text check (block_hash is null or block_hash ~ '^0x[0-9a-fA-F]{64}$'),
  transaction_hash text check (transaction_hash is null or transaction_hash ~ '^0x[0-9a-fA-F]{64}$'),
  log_index integer check (log_index is null or log_index >= 0),
  evidence_hash text check (evidence_hash is null or evidence_hash ~ '^0x[0-9a-fA-F]{64}$'),
  correlation_id uuid,
  occurred_at timestamptz,
  recorded_at timestamptz not null default now(),
  check ((transaction_hash is null and log_index is null) or
         (transaction_hash is not null and log_index is not null))
);

create unique index if not exists financial_events_chain_log_unique
  on aureon_finance.financial_events(chain_id, token_address, transaction_hash, log_index)
  where transaction_hash is not null;

create unique index if not exists financial_events_domain_once
  on aureon_finance.financial_events(event_type, domain_reference)
  where domain_reference is not null
    and event_type in ('game_liability_created','player_claim_paid','jackpot_paid');

create table if not exists aureon_finance.reconciliation_runs (
  id uuid primary key default gen_random_uuid(),
  chain_id bigint not null check (chain_id > 0),
  token_address text not null check (token_address ~ '^0x[0-9a-fA-F]{40}$'),
  registry_version integer not null check (registry_version > 0),
  canonical_block_number bigint not null check (canonical_block_number >= 0),
  canonical_block_hash text not null check (canonical_block_hash ~ '^0x[0-9a-fA-F]{64}$'),
  observed_total_supply numeric(78,0) not null check (observed_total_supply >= 0),
  observed_custody_balance numeric(78,0) not null check (observed_custody_balance >= 0),
  protected_liability numeric(78,0) not null check (protected_liability >= 0),
  unexplained_difference numeric(78,0) not null,
  result_state text not null check (result_state in ('matched','mismatch','stale','disputed')),
  software_version text not null,
  evidence_hash text not null check (evidence_hash ~ '^0x[0-9a-fA-F]{64}$'),
  created_at timestamptz not null default now(),
  unique(chain_id, token_address, canonical_block_number, canonical_block_hash)
);

-- Finalized history is corrected by a new compensating event, never by mutation.
create or replace function aureon_finance.reject_history_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'AUREON financial history is append-only; insert a compensating record';
end;
$$;

revoke all on function aureon_finance.reject_history_mutation() from public, anon, authenticated;

drop trigger if exists financial_events_append_only on aureon_finance.financial_events;
create trigger financial_events_append_only
before update or delete on aureon_finance.financial_events
for each row execute function aureon_finance.reject_history_mutation();

drop trigger if exists reconciliation_runs_append_only on aureon_finance.reconciliation_runs;
create trigger reconciliation_runs_append_only
before update or delete on aureon_finance.reconciliation_runs
for each row execute function aureon_finance.reject_history_mutation();

alter table aureon_finance.chain_registry enable row level security;
alter table aureon_finance.financial_events enable row level security;
alter table aureon_finance.reconciliation_runs enable row level security;

revoke all on all tables in schema aureon_finance from public, anon, authenticated;
revoke all on all sequences in schema aureon_finance from public, anon, authenticated;
grant select, insert, update on aureon_finance.chain_registry to service_role;
grant select, insert on aureon_finance.financial_events to service_role;
grant select, insert on aureon_finance.reconciliation_runs to service_role;

-- Intentionally no PUBLIC/anon/authenticated policies and no browser-facing RPC.
-- AUC payout controls remain disabled; no AUC event rows or chain registry rows
-- are seeded until a deployment is verified.

commit;

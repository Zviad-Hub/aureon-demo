import { readFileSync } from 'node:fs';
import testRunner from 'node:test';
import assert from 'node:assert/strict';

const sql = readFileSync('supabase/migrations/20261214_aureon_finance_foundation.sql', 'utf8');

testRunner('AUC finance schema is isolated from public demo ledgers', () => {
  assert.match(sql, /create schema if not exists aureon_finance/i);
  assert.doesNotMatch(sql, /alter table\s+public\./i);
  assert.doesNotMatch(sql, /update\s+public\.(demo_credit_accounts|demo_credit_ledger|aureon_house_ledger)/i);
  assert.match(sql, /revoke all on schema aureon_finance from public, anon, authenticated/i);
  assert.match(sql, /grant usage on schema aureon_finance to service_role/i);
});

testRunner('AUC quantities use exact integer base units and idempotent chain log identity', () => {
  assert.match(sql, /amount_base_units numeric\(78,0\)/i);
  assert.match(sql, /idempotency_key text not null unique/i);
  assert.match(sql, /unique index if not exists financial_events_chain_log_unique/i);
  assert.match(sql, /unique\s*\(chain_id, token_address, canonical_block_number, canonical_block_hash\)/i);
});

testRunner('financial event and reconciliation history cannot be mutated', () => {
  assert.match(sql, /before update or delete on aureon_finance\.financial_events/i);
  assert.match(sql, /before update or delete on aureon_finance\.reconciliation_runs/i);
  assert.match(sql, /append-only/i);
});

testRunner('migration does not register an unverified token or enable payouts', () => {
  assert.doesNotMatch(sql, /insert into aureon_finance\.chain_registry/i);
  assert.doesNotMatch(sql, /update\s+public\.aureon_payout_control/i);
  assert.doesNotMatch(sql, /payouts_enabled\s*=\s*true/i);
});

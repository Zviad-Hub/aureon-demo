# AUREON Supabase migration preflight — 2026-12-14

**Purpose:** controlled rollout notes for the additive DEMO treasure reward-cap migration.  
**Target project:** `ftfntbkpksjjyrpillmq` (AUREON demo Supabase project).  
**Status:** preflight reviewed; **not applied**.

## Important scope distinction

`20261214_aureon_treasure_reward_cap.sql` hardens the existing DEMO treasure reward path. It does not create, mint, deploy, or initialize the AUC ERC-20 token contract. AUC token deployment is a separate Solidity/network operation and requires explicit wallet approval.

## Read-only production preflight

Read-only checks against the live project on 2026-12-14 confirmed:

- Project status: `ACTIVE_HEALTHY`; PostgreSQL 17.
- Existing treasure claims: 13; reward range 5–200 demo credits; zero existing rows outside the proposed 1–2,000 cap.
- Winning game rounds checked: 178; observed stake range 5–100; zero stakes outside the configured allowlist.
- Demo credit accounts: 7; no negative `withdrawable_balance` values.
- Existing treasure claim and options RPCs are `SECURITY DEFINER`, use an empty `search_path`, and are executable by `service_role` (plus the owner).
- Existing RLS policies restrict player reads to their own rows.
- Current Supabase security warning: leaked-password protection is disabled. This is not caused by this migration, but should be enabled when available in the project plan/settings.

These checks do not replace a restorable backup or a post-migration verification.

## AUC token registry is already present

The live `public.aureon_asset_registry` already has two separate records:

- `DEMO_AUC`: active demo credits, internal network, zero decimals, non-transferable and non-redeemable.
- `AUC`: planned on-chain asset, EVM family, 18 decimals, no chain ID or contract address yet, and not activated for transfers/redemption.

Therefore no SQL migration is needed to create an AUC token record. The AUC ERC-20 itself is the Solidity contract in `contracts/AureonToken.sol`; it is not created by SQL. Its fixed one-time 100,000,000 AUC supply and constructor allocations are encoded in that contract. The AUC registry record should only be changed to `deployed` with chain ID 11155111 and the verified contract address after the actual Sepolia deployment and read-only verification. Do not write a guessed or pre-deployment contract address into the database.

## Migration behavior

The additive migration:

1. Adds a validated check limiting stored demo treasure rewards to 1–2,000.
2. Replaces `get_aureon_treasure_options(uuid)` with an eligible-source stake guard.
3. Replaces `claim_aureon_treasure(uuid,uuid,integer)` with allowlisted stake checks, a 2,000 reward cap, account row locking, claim replay protection, ledger insertion, and player-state synchronization.
4. Revokes execution from `PUBLIC`, `anon`, and `authenticated`; grants execution to `service_role`.

**Compatibility fix included:** the replacement claim function increments both `demo_credit_accounts.balance` and `demo_credit_accounts.withdrawable_balance`. This preserves the live project's existing rule that earned treasure rewards are withdrawable. The regression test asserts both increments.

The migration does not rewrite existing account balances or existing claim rows.

## Deployed Edge Function is a separate release

The live `hyper-function` is currently version 23. Its deployed source still uses modulo-based bounded random selection and floating-point slot payout calculation. The branch contains the newer rejection-sampling and integer-payout fixes, but those changes have **not** been deployed to the live Edge Function.

The treasure SQL migration keeps the same RPC names and argument signatures, so the SQL migration and Edge Function release can be staged separately. Applying this SQL migration alone will not update the live slot RNG or payout arithmetic. Treat the Edge Function update as a separate, tested deployment with its own explicit release approval.

## Migration-history drift — do not blanket-push yet

The live `supabase_migrations.schema_migrations` table currently contains 11 entries. The repository currently contains 29 SQL migration files. Several existing schema objects are present in the live database without a corresponding entry in that history table.

Until the older schema changes are reconciled with migration history, **do not run a blanket `supabase db push` of the whole repository**: it may attempt to replay historical files against already-existing objects or data.

For the next controlled step, apply only this reviewed additive migration through the Supabase migration mechanism after:
- confirming a current restorable backup/restore point;
- confirming no concurrent schema deployment is running;
- obtaining the owner's explicit approval for this live database change.

## Post-apply verification checklist

Run read-only checks and require all of the following:

- Exactly one migration-history entry for `aureon_treasure_reward_cap`.
- Constraint `aureon_treasure_claims_demo_reward_cap` exists and is validated.
- `claim_aureon_treasure` still has `SECURITY DEFINER`, empty `search_path`, and service-role-only execution (besides owner).
- Its body increments both `balance` and `withdrawable_balance` by the same `v_reward`.
- Existing treasure claim count and reward amounts remain unchanged.
- Existing account balances remain unchanged by the migration itself.
- Supabase security/performance/health issues are rechecked.

Do not create a fake production claim merely to test the new function. Exercise the claim path in an isolated test environment with test data before using it for real player activity.

## Release boundary

This migration is a DEMO database hardening step only. It does not approve AUC tokenomics, production RTP, player-pool accounting, real withdrawals, or mainnet launch. The unresolved principal lifecycle and financial policy gates remain separate blockers for real-value launch.

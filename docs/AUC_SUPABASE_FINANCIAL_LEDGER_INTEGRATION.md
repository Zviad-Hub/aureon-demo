# AUREON Supabase Financial Ledger Integration Boundary

Status: **BACKEND INTEGRATION DESIGN ONLY — NO DATABASE MIGRATION OR LIVE SCHEMA CHANGE MADE**

## 1. Purpose

This document defines how the future AUC financial event projection may integrate with the existing AUREON Supabase project without confusing the current DEMO_AUC game economy with real ERC-20 AUC custody or liabilities.

The live Supabase project was inspected read-only on 13 December 2026. The database currently contains the DEMO_AUC player/game ledger and withdrawal workflow, plus preliminary AUC payout-control/queue structures. This inspection did not change tables, functions, policies, secrets, Edge Functions or user data.

**Hard boundary:** the existing DEMO_AUC ledger is not an AUC liability ledger. Sepolia deposit verification that credits DEMO_AUC is not proof of an AUC deposit, AUC ownership, AUC game win or withdrawable AUC liability. No existing table or function may be silently repurposed to represent real AUC.

## 2. Observed current Supabase state

The following observations describe the connected project at inspection time and may change as the project evolves.

### Existing demo/game tables

- `demo_credit_accounts`: separate demo balance, FREE SPIN balance and withdrawable demo balance.
- `demo_credit_ledger`: player entries with demo-specific entry types such as welcome gift, testnet credit, game debit and game win.
- `aureon_game_rounds`: current game rounds with stake, win amount and outcome; this is the demo game history, not an on-chain AUC settlement record.
- `aureon_house_ledger`: explicitly constrained to `asset_code = 'DEMO_AUC'`.
- `demo_game_balance_syncs`: idempotency/sync records for the demo balance flow.
- `aureon_treasure_claims`: demo treasure reward claims.
- `user_wallet_links` and `wallet_link_challenges`: verified player wallet-link state and signature challenge records. A wallet link alone is not an AUC claim or proof of custody.

### Existing withdrawal and payout structures

- `aureon_withdrawal_requests` stores the existing demo withdrawal request types and a Sepolia network label. Its amount fields are demo credit accounting; they are not ERC-20 AUC base units.
- `aureon_payout_jobs` supports asset labels including DEMO_AUC and AUC, but its current trigger enqueues withdrawal jobs as `DEMO_AUC` with status `blocked`. The queue must not be treated as a ready AUC payment system.
- `aureon_payout_control` is fail-closed by default and currently has payouts disabled. Its configuration row is not evidence that an AUC contract is deployed or that a signer is ready.
- The current withdrawal request function automatically approves a demo-balance request after server-side balance and wallet checks, while explicitly reporting `payout_sent = false`. That workflow must not be reused for AUC withdrawals.

### Existing privileged functions and access observations

Read-only inspection found public-schema `SECURITY DEFINER` functions for demo settlement, verified Sepolia demo crediting, withdrawal processing and payout queue operations. Their observed function ACLs granted execution to `postgres` and `service_role`, not `anon` or `authenticated`. The existing `SECURITY DEFINER` functions use an empty search path and schema-qualified references.

The inspected public tables had RLS enabled. The visible player-facing policies were primarily SELECT-own-row policies, with profile self-update as a separate policy. This is a useful boundary, not a complete security audit: table grants, triggers, Edge Function authentication, secret handling, all function bodies and every policy must be re-reviewed before any AUC integration.

## 3. Non-negotiable separation rules

1. Keep DEMO_AUC and AUC as separate asset identities in every API, table, event, UI label and calculation.
2. DEMO_AUC balances remain non-redeemable demo balances. They must never be converted into AUC liabilities by a database update.
3. A Sepolia transaction may be a testnet transfer of ETH or another token. It is not an AUC transfer unless the exact deployed AUC contract address, chain ID, token decimals, recipient and successful receipt are verified.
4. Never use DEMO_AUC credits, `demo_credit_ledger`, `aureon_house_ledger`, demo round outcomes or a client balance as proof of an AUC obligation.
5. Existing `aureon_withdrawal_requests` and `aureon_payout_jobs` must remain demo-only until a separately reviewed AUC withdrawal architecture is implemented. Do not simply change an asset_code or status to enable payouts.
6. The future AUC ledger is an off-chain event projection and reconciliation aid. It is not the source of truth for token balances or on-chain liabilities.
7. A verified wallet link is not an authorization to pay any arbitrary amount. AUC claims must bind the finalized liability to the verified recipient and use the on-chain claim mechanism.
8. Never place a private key, seed phrase, wallet password, OTP, signing secret or Supabase service-role key in a table, event payload, browser bundle, log or evidence hash input.

## 4. Recommended future database boundary

Prefer a dedicated non-exposed schema such as `aureon_finance` for AUC financial projection and reconciliation records. Do not place new AUC financial tables in the public Data API schema unless a documented use case requires exposure.

Candidate tables (names are design suggestions, not created objects):

### `aureon_finance.chain_registry`

One reviewed record per supported chain/token deployment:
- chain ID;
- token contract address;
- decimals;
- Vault address;
- four segment addresses;
- expected fixed total supply;
- deployment/configuration version;
- activation state and review evidence.

Only approved server-side operators may change registry records. A contract address must never be inferred from an environment default or user input. Sepolia and Mainnet deployments are separate registry records.

### `aureon_finance.financial_events`

Append-only event projection:
- UUID event ID;
- unique idempotency key;
- event type and lifecycle status;
- chain ID and token contract;
- source/destination address and fixed segment enum;
- amount in exact integer base units;
- related round, claim, campaign, period or Vault request ID;
- policy/formula version;
- UTC creation/finalization timestamps;
- block number/hash, transaction hash and log index;
- finality/reorg state;
- evidence hash and correlation ID;
- actor/authorization reference without credentials.

Recommended uniqueness:
- unique idempotency key;
- unique `(chain_id, token_address, transaction_hash, log_index)` for an indexed on-chain log;
- unique domain reference where a domain transition is strictly one-time, such as one finalized settlement ID creating its liability.

Store uint256 token quantities without floating-point conversion. A database `numeric(78,0)` representation is a candidate for exact 256-bit unsigned integer quantities; validate the range and serialization at the application boundary. UI decimal AUC strings are display-only and must not be used as arithmetic inputs.

### `aureon_finance.reconciliation_runs`

One immutable run per selected canonical block:
- chain ID, token and registry version;
- block number and block hash;
- total supply and custody balances;
- Vault budgets/releases/reservations;
- segment liabilities, commitments, buffers and reservations;
- event range and software/formula version;
- exact differences;
- evidence hash and reviewer state.

A non-zero unexplained difference must mark the affected financial domain disputed and block risky outgoing actions. Never "fix" a mismatch by editing historical events.

### `aureon_finance.outbox` (optional after architecture review)

A transactional outbox may coordinate backend processing, but it must not itself be considered proof of a chain transaction. Every worker operation needs a unique idempotency key, lease/lock, bounded retries and canonical receipt reconciliation. A timeout must not trigger a duplicate payment.

## 5. Access control and database hardening

- Keep the AUC financial schema outside exposed API schemas where possible.
- Revoke default access from `PUBLIC`, `anon` and `authenticated`; grant only the minimum backend role required.
- If any table is exposed, enable RLS and write explicit policies based on actual authorization needs. `TO authenticated` alone is not sufficient authorization.
- Never use user-editable `raw_user_meta_data` for admin/financial authorization.
- Use `SECURITY INVOKER` by default. If a `SECURITY DEFINER` function is strictly required, put it in a non-exposed schema, use an empty fixed search path and schema-qualified names, validate all arguments and state transitions, revoke EXECUTE from PUBLIC/anon/authenticated, and grant only the exact backend role.
- Do not accept a caller-supplied `user_id` as proof of identity in a browser-callable privileged function. Authenticate the caller or keep the function service-role-only and verify the server-side authorization context.
- Do not let a database admin flag alone authorize on-chain money movement. Contract roles, exact request parameters, timelocks and wallet signatures remain authoritative.
- Add immutable-event protection: reject UPDATE/DELETE on finalized financial events. Corrections are linked compensating events.
- Apply constraints for non-negative amounts, fixed enum values, valid chain/address/hash formats, unique IDs and legal state transitions.
- Review grants, RLS, views, triggers and function ACLs together; RLS does not replace object-level GRANT/REVOKE.

## 6. Chain indexer and finality model

A future indexer must:
1. read only from the configured chain and exact registered token/Vault/segment addresses;
2. validate event signatures and indexed contract addresses;
3. store transaction hash, log index, block number and block hash;
4. wait for the approved confirmation/finality threshold;
5. reconcile canonical block hashes and handle reorgs by marking affected projections disputed/reorged, not deleting history;
6. enforce unique log identity and idempotency;
7. compare indexed transfers with actual ERC-20 balances and contract counters at the same block;
8. stop new outgoing operations if RPC/indexer state is stale, inconsistent or unavailable.

The existing Sepolia DEMO_AUC deposit credit function is not this indexer. It credits a demo balance and must remain clearly labelled as such.

## 7. Backend-to-contract responsibilities

| Concern | Authoritative layer | Supabase's role |
|---|---|---|
| AUC total supply and token balances | ERC-20 contract at canonical block | Cached projection and reconciliation |
| Vault budgets, release/reallocation request state | Vault contract | Searchable event projection |
| Game exposure and finalized game obligations | Future Game Treasury contract + reviewed settlement proof | Event projection and reconciliation |
| Player outstanding liability and claim payment | Future Player Protection contract | Player-facing status projection |
| Jackpot earmarks and unpaid awards | Future Jackpot contract + verifiable game proof | Campaign evidence index and status projection |
| Company obligations and withdrawals | Future Company Treasury contract + approved governance | Reporting projection |
| Verified wallet ownership | Wallet signature verification plus stored binding | Wallet-link record; never sufficient alone for payout |
| AUC claim signature | Dedicated isolated signer service | Claim request metadata; never store signing key |
| UI status | Confirmed chain/backend state | Read model only |

## 8. Safe implementation sequence

1. Keep all existing DEMO_AUC tables, functions and game behavior unchanged.
2. Complete and independently review the contract-side accounting and claim/settlement interfaces first.
3. Approve exact chain/token/Vault/segment registry records only after a real deployment is separately authorized and verified.
4. Create a local migration for a private AUC financial schema; do not mutate the live project during design.
5. Test schema constraints, append-only behavior, idempotency, RLS/grants and role separation in a disposable development database.
6. Implement a read-only chain indexer and reconcile a known testnet block before any signing or payout worker exists.
7. Add backend event ingestion with replay/reorg tests.
8. Add claim-signing only after the contract claim interface, signer custody, revocation and recipient binding have passed independent review.
9. Keep AUC payouts disabled until exact contract deployment, verified balances, liability reconciliation, key controls and explicit founder authorization are complete.

## 9. Verification and change record

Read-only inspection on 13 December 2026 confirmed the existing demo tables and migration history, RLS enabled on inspected public tables, and the current demo-specific functions and payout controls described above. No SQL DDL, DML, policy, grant, secret, Edge Function or Supabase setting was changed during this work.

This specification is not a database migration, security audit or authorization to enable payouts. Before implementation, re-check the live schema and current Supabase documentation because the project may have changed since this snapshot.

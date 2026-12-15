# AUREON Atomic Player Settlement Route — Engineering Decision

Status: design gate; not deployable or production-ready.

## Scope

Define the only acceptable path for a finalized, positive player payable to become a withdrawable AUC claim. This document does not authorize deployment, token transfers, live wagering, or any irreversible financial action.

## Existing verified building blocks

- `AureonGameRoundController` resolves and pins the registered adapter, adapter code hash, rules hash, configuration hash, and frozen round config. It reserves worst-case player outflow before the round.
- `AureonGameRoundLedger` moves a positive finalized payable into `outstandingObligations`. Its `markFunded` transition requires an exact match to the round's recorded payable and changes the round to `SETTLEMENT_FUNDED`.
- `AureonPlayerProtectionReserve` accepts a claim record only from its configured Vault, requires the reserve token balance to cover all unpaid liabilities, and pays the full claim only to the wallet frozen in that claim.
- `AureonTreasuryVault` currently supports delayed, owner-requested releases from the Vault to fixed segment contracts. It does not currently provide an automatic game-settlement forwarding route.
- `AureonGameTreasury` currently has no outbound transfer or approval function.

## Required atomic sequence

For a positive, finalized payable, one EVM transaction must perform all of the following or revert all of them:

1. The player/round controller loads the stored round and requires status `RESULT_FINALIZED`.
2. The controller derives the claim ID deterministically from the immutable round ID and settlement domain, and uses the round's stored player reference, bound wallet, rules version, and exact payable. No caller-supplied replacement wallet or amount is accepted.
3. The fixed Game Treasury authorizes only the exact amount for the fixed Vault/settlement router, with no standing unlimited allowance. The authorization is consumed in the same transaction.
4. The Vault/settlement router verifies the caller is the one-time configured controller, verifies the source is the fixed Game Treasury segment and the destination is the fixed Player Protection segment, and transfers exactly the payable amount from Game Treasury to Player Protection.
5. The Player Protection Reserve records the matching claim. Its existing balance-delta/liability checks must remain effective; the claim must be backed by the exact transferred tokens and all earlier unpaid liabilities.
6. The controller calls `ledger.markFunded(roundId, exactAmount)`, clearing the matching outstanding obligation and marking the round `SETTLEMENT_FUNDED`.
7. Any failed check, token transfer, claim record, or ledger transition reverts the entire transaction. No partial settlement, alternate recipient, replay, or owner bypass is allowed.

The ordering of steps 4–6 is safe only because EVM transaction atomicity rolls back the token movement, claim storage, and ledger state together. External calls must be protected against reentrancy and must use exact balance-delta checks.

## Zero-payable loss path

A loss has no player payout claim. It must release the round's reserved maximum exposure and reach a terminal loss state without creating a zero-value claim. The current ledger already moves a zero payable to `LOSS_FINALIZED`, but there is no separately verified stake-principal accounting or transfer of the player's stake to the company/game accounting destination.

## Blocking gaps — do not enable real-value play

1. **Stake custody and principal:** `OpenRoundParams.stakeAmount` is emitted but is not stored in the ledger. `confirmStake` is a trusted role assertion; it does not prove a token transfer or escrow. There is no refund path for cancelled, failed, or disputed rounds.
2. **Treasury authorization:** Game Treasury has no exact-amount, controller-gated approval/transfer method; Vault has no controller-gated settlement-forwarding method or one-time controller binding.
3. **Atomic integration:** Controller does not yet call Vault/Player Protection and does not expose a settlement method that performs the claim and `markFunded` in one transaction.
4. **Randomness finality:** The controller trusts a configured randomness-verifier address and nonzero bytes. It does not independently verify a VRF proof or canonical finality.
5. **Disputes and pause policy:** There is no complete timeout, dispute, refund, or pause state machine for in-flight rounds.
6. **Economic policy:** The 7%/93% accounting base, order of operations, rounding, and treatment of stake principal must be formally fixed before payout arithmetic is coded. Withdrawal network fee remains separate from the company share per current product policy.

## Required tests before implementation is accepted

- Exact payable moves from Game Treasury to Player Protection and creates one claim for the round's frozen wallet.
- The same transaction clears exactly the matching controller obligation.
- A forced revert at each external-call boundary leaves token balances, claim records, round state, and aggregate liabilities unchanged.
- Wrong caller, wrong source/destination, wrong round, mismatched amount, wrong rules version, duplicate claim, replay, stale controller, and unconfigured dependency all fail closed.
- No standing unlimited allowance; exact allowance is consumed or reset to zero.
- Two independent rounds cannot overbook Game Treasury or Player Protection liabilities under interleaved settlement.
- Reentrancy and fee-on-transfer/non-standard token behavior are rejected.
- Zero-payable loss, unstaked cancellation, stake refund, and disputed-round paths are independently tested.
- Full suite and CI pass on the exact commit.

## Release gate

Until all blocking gaps and tests above are resolved, the AUC contracts remain a test foundation only. Do not deploy them for real funds or enable real-value wagering. The current 82-test passing result validates the existing foundation, not this not-yet-implemented route.

## Verified status correction — 2026-12-14

This addendum supersedes any older blocker above that conflicts with the current branch implementation:

- Player stake amount is now stored in each round record.
- Controller stake confirmation is Vault-only; the legacy verifier-only confirmation entry point is disabled.
- Game Treasury has a Vault-only per-round principal subledger and aggregate HELD / ALLOCATED / REFUNDABLE / REFUNDED counters. Only receipt into HELD is implemented.
- Treasury Vault now performs exact-allowance player ingress, exact Vault/Game Treasury balance-delta checks, principal recording and controller confirmation atomically.
- Game Treasury free liquidity excludes HELD, ALLOCATED and REFUNDABLE principal and fails closed when that amount is under-backed.
- The controller reserves maximum player outflow against this free-liquidity value.
- A zero-payable finalized loss remains distinct from a positive winnings claim. A regression test confirms that zero-payable finalization leaves the player's principal in HELD and protected.

Still missing: normal-round principal allocation/consumption, terminal VOID_REFUNDABLE authorization, full-principal refund transfer, the atomic Game Treasury-to-Player Protection winnings funding route, independent randomness proof/finality verification, and frozen fee arithmetic. The trusted randomness-verifier role is not a proof verifier.

The latest code test commit `2784ec3c60d919b92e870685981ed083ed156915` passed both GitHub Actions workflows: AUREON foundation checks and AUREON contract checks. A separate policy-neutral principal transition audit is recorded in `AUC_PRINCIPAL_LIABILITY_TRANSITION_AUDIT.md`.

This remains a test foundation only. No deployment, mint, live-value transfer or real-value play is authorized by these updates.


## Verified Vault release hardening — 2026-12-14

- Segment release execution now checks the exact token balance decrease at the Vault and exact token balance increase at the fixed recipient. A mismatch reverts the complete release and its accounting changes.
- The Vault regression test asserts both sides of the exact balance delta for a successful release.
- Code commit `2c018900b26d871ba600f9e2890d8a10105ff805` passed both GitHub Actions workflows: AUREON contract checks and AUREON foundation checks.
- This hardening verifies Vault-to-segment release accounting only. It does not implement the still-missing atomic Game Treasury-to-Player Protection settlement route and does not change the policy gates above.


## Round-finalization replay hardening — 2026-12-14

- Controller regression coverage now proves that a round cannot be finalized before the configured Vault confirms the exact stake, and that a second finalization attempt cannot alter the recorded result digest, payable, status, or aggregate totals.
- Both CI workflows passed on controller test commit `c85313960f091b7458d0e1c79a49c4c5eb2d9487`: AUREON foundation checks and AUREON contract checks.
- A further ledger regression test now asserts that open, stake-confirmed, and zero-payable loss rounds cannot enter the funded state. This test is on the subsequent commit and its CI is pending.


## Funding-state and positive-payable regression coverage — 2026-12-14

- The ledger test suite now explicitly rejects attempts to mark OPEN, STAKE_CONFIRMED, and LOSS_FINALIZED rounds as funded. It verifies that a zero-payable loss leaves both open exposure and outstanding obligations at zero. Both CI workflows passed on commit `895e5f02a194ad9d8128efd95516c10841e28a1a`.
- The test-only adapter can now produce a controlled positive payable. Controller coverage verifies that a positive finalized payable moves from open exposure into the exact outstanding obligation and that free liquidity is reduced by that obligation, operating buffer and pending reallocation. Both CI workflows passed on commit `168244fd0ce862491948168fdf151b3ebe8b1a25`.
- The configurable adapter is strictly a test fixture; it is not a production game adapter and is not evidence of VRF security or a funded player claim.


## Atomic Game Treasury → Player Protection route: implementation boundary review — 2026-12-14

### Verified current contract boundary

- `AureonGameTreasury` currently accepts stake principal only through the configured Vault and records each round as `HELD`. It has no outbound token-transfer method. Its `availableGameLiquidity()` excludes `HELD`, `ALLOCATED`, and `REFUNDABLE` principal and fails closed if those principal balances are under-backed.
- `AureonPlayerProtectionReserve` accepts claim records only from its fixed Vault. It checks that the reserve token balance backs all unpaid claims, then pays the full gross amount once to the wallet frozen in the claim. Both reserve and claimant token deltas must be exact.
- `AureonGameRoundController` currently exposes round terms and records a finalized payable as an outstanding obligation, but it has no externally callable settlement-funding transition. The ledger's `markFunded` is an internal library transition and only accepts `RESULT_FINALIZED`.
- `AureonTreasuryVault` currently has atomic stake ingress, but its ordinary segment-release requests are timelocked. Those requests are not suitable for round settlement and must not be repurposed as a payout route.

### Required single-transaction sequence

The future settlement entry point must be callable only by the configured trusted settlement executor (the Vault) and must perform, in this order, within one EVM transaction:

1. Read the controller's frozen round terms and require status `RESULT_FINALIZED`, nonzero payable, and the exact player reference, wallet, round ID, rules version and payable amount.
2. Derive a deterministic unique claim ID from the Vault address and round ID (or enforce an equally strong one-claim-per-round invariant); do not accept an arbitrary recipient or caller-selected amount.
3. Ask the fixed Game Treasury to transfer exactly the finalized payable to the fixed Player Protection Reserve. Game Treasury must independently check the controller's finalized terms and that the round's principal remains separately protected. Verify exact source decrease and reserve increase.
4. Have the fixed Player Protection Reserve record the claim for the frozen player wallet and exact gross amount. Its existing backing check must pass.
5. Have the controller transition the same round from `RESULT_FINALIZED` to `SETTLEMENT_FUNDED`, removing exactly that payable from outstanding obligations. This transition must be callable only by the configured Vault and reject replay, mismatched amount, wrong round, and any non-finalized state.
6. Emit one settlement event containing round ID, claim ID, player reference, wallet and exact amount.

Any failure at any step must revert the token transfer, claim creation, and controller accounting update together. The player later claims from Player Protection; the claim path must continue to use the frozen wallet and exact full amount.

### Non-negotiable safeguards for implementation and tests

- No unlimited ERC-20 approval; prefer direct exact transfer from Game Treasury to the fixed reserve, or a one-transaction exact allowance that is reset to zero.
- No user-supplied destination, no owner sweep, no arbitrary amount, no partial payout, no alternate route around Player Protection.
- Verify exact token deltas at both ends. Fee-on-transfer, rebasing, or otherwise non-exact token behavior must revert.
- Verify reserve backing after funding and before claim; a funded claim must never be recorded without actual token backing.
- Verify replay protection and atomic rollback by deliberately forcing the reserve-record step and controller-finalization step to revert after the transfer is attempted.
- Keep normal stake principal accounting separate. The current principal state is `HELD`; whether and when it becomes `ALLOCATED`, `REFUNDABLE`, or `REFUNDED` remains a separate policy decision. Do not treat a normal loss as permission to consume principal.
- The controller's randomness-verifier role remains a trusted boundary, not proof verification. The settlement route must not be described as VRF-secure until independent proof and finality verification is implemented.
- The current contracts do not yet satisfy this route. This section is a reviewed implementation specification, not a claim that payouts are operational.

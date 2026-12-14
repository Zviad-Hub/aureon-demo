# AUREON — Atomic Funding Test Plan and Adversarial Harness

Status: **TEST PLAN ONLY — NO GAME FUNDING IMPLEMENTATION EXISTS**

Baseline reviewed: `e91bcc334ccd4cd58d73c074ae387470ea08f37c`.

This plan extends:
- `AUC_SOLIDITY_ATOMIC_FUNDING_INTERFACE_DRAFT.md`
- `AUC_GAME_TREASURY_PLAYER_PROTECTION_INTERFACE.md`
- `AUC_ATOMIC_GAME_TO_PLAYER_PROTECTION_FUNDING.md`

The repository currently has Hardhat tests for fixed token supply, Vault allocation, segment wiring and locked segment behavior. The Game Treasury and Player Protection contracts are still locked-balance shells. The tests below are therefore acceptance criteria for a future implementation, not claims that these behaviors already exist.

## 1. Existing test baseline

Existing Hardhat suite covers:
- fixed AUC supply and initial allocation;
- four unique fixed segment recipients;
- reciprocal Vault/token/segment wiring;
- direct and allowance-based transfer restrictions;
- one-time Vault budget setup;
- normal 48-hour and emergency 10-minute Vault release delays;
- segment budget and pending-reservation accounting;
- pause, ownership, cancellation and deterministic reservation invariants;
- absence of Player Protection sweep/claim/outbound functions in the current shell.

The current suite does **not** yet exercise a Game Treasury round lifecycle, a funded Player Protection liability, or an atomic settlement handoff.

## 2. Required fixture architecture

Create one isolated Hardhat fixture that deploys the actual AUREON contracts plus narrowly scoped test-only helpers:

1. Actual `AureonTreasuryVault`.
2. Actual `AureonToken` bound to that Vault.
3. Actual `AureonGameTreasury` implementation once its round/exposure ledger exists.
4. Actual `AureonPlayerProtectionReserve` implementation once its liability ledger exists.
5. Existing Jackpot and Company segment shells for fixed slot wiring.
6. Test-only mock variants for failure injection:
   - transfer-reverting ERC-20;
   - fee-on-transfer ERC-20;
   - callback/reentrancy attempt helper;
   - Game Treasury mock that can revert before/after state write;
   - Player Protection mock that can reject a liability write;
   - deliberately miswired Vault/segment fixtures.

Mocks must never replace tests against the actual AUC token and actual segment contracts. Failure mocks are supplementary adversarial cases only.

The AUC production token is fixed-supply, standard ERC-20, non-rebasing and non-fee-on-transfer. The test suite must prove that the funding route rejects any unexpected balance delta rather than silently accepting a non-standard token.

## 3. Atomic success assertions

For a finalized settlement with amount `A), capture immediately before the call:

- `G_before`: Game Treasury AUC balance;
- `V_before`: Vault AUC balance;
- `P_before`: Player Protection AUC balance;
- `O_before`: Game Treasury finalized unpaid obligations;
- `L_before`: Player Protection outstanding liabilities;
- `pendingReserved_before`: Vault owner-request pending reservation;
- all Vault segment budgets, pending and released counters.

Call `fundFinalizedPlayerLiability(settlementId)` from an unrelated keeper account.

After success, assert:

- `G_after == G_before - A`;
- `V_after == V_before`;
- `P_after == P_before + A`;
- `O_after == O_before - A`;
- `L_after == L_before + A`;
- exactly one liability exists for the settlement ID;
- recorded player wallet equals the wallet frozen when the round was accepted;
- recorded player reference, amount and policy version match finalized Game Treasury storage;
- Game Treasury state is `SETTLEMENT_FUNDED`;
- Player Protection liability state is `FINALIZED` (or the exact approved funded state name);
- Vault `pendingReserved`, segment budgets, segment pending and segment released counters are unchanged;
- the emitted event identifies the exact settlement, player, wallet, amount and policy version.

This proves that the Vault is a transit point, not a source of player-liability funding or spendable reserve.

## 4. Mandatory rollback tests

For each failure below, assert the complete pre-call state is restored: all three token balances, Game Treasury round state and obligation, Player Protection liability totals and ID mappings, Vault counters, and relevant events (no persisted logs from a reverted transaction).

| Injected failure | Expected result |
|---|---|
| Unknown settlement ID | Revert; no balance or state change |
| Round is not `RESULT_FINALIZED` | Revert; no funding |
| Round is disputed, voided, cancelled, refunded or otherwise ineligible | Revert; no funding |
| Settlement already funded | Revert; no second transfer or liability |
| Zero payable amount | Revert |
| Payout exceeds round maximum exposure | Revert |
| Frozen player wallet is zero or invalid | Revert |
| Game Treasury rejects fixed Vault caller | Revert |
| Player Protection rejects fixed Vault caller | Revert |
| Game Treasury token transfer reverts | Entire call reverts |
| Vault → Player Protection token transfer reverts | First transfer and all state writes revert |
| Player Protection liability record reverts | Both transfers and all state writes revert |
| Wrong returned settlement ID | Entire call reverts |
| Wrong policy version or wallet mismatch | Entire call reverts |
| Vault balance delta is not exactly `+A` | Entire call reverts |
| Game Treasury balance delta is not exactly `-A` | Entire call reverts |
| Player Protection balance delta is not exactly `+A` | Entire call reverts |
| Vault final balance differs from `V_before` | Entire call reverts |

The exact Game Treasury balance delta is a required check in addition to the Vault and Player Protection deltas. Checking only the destination balances is insufficient to prove the source paid the amount.

## 5. Replay, ordering and concurrency

- Submit the same settlement ID twice sequentially: second call must revert and all balances remain unchanged.
- Submit two different finalized settlement IDs for the same player: both may fund once; aggregate and per-player liabilities increase by the exact sum.
- Submit two different players' settlements: each frozen wallet receives the correct separate liability record.
- Create multiple pending owner Vault requests before funding. Funding must not consume or alter those reservations.
- Attempt owner budget request/cancel/execute callbacks during the funding call. They must not use transient Vault transit funds or alter the in-progress funding operation.
- Attempt reentrant funding with the same and a different settlement ID. Both nested attempts must fail.
- Verify duplicate settlement IDs and duplicate liability IDs are impossible even when calls are interleaved.
- Verify a failed first attempt does not poison the ID: after the underlying issue is corrected, a valid retry may succeed exactly once, because the failed transaction left no state changes.

## 6. Solvency and exposure invariants

After every successful and failed test operation, assert:

### Game Treasury

`G - R - O - B_G - P_G >= 0`

A new round with exposure `E) is accepted only when:

`G - R - O - B_G - P_G >= E`

### Player Protection

`P - L - B_P - R_P >= 0`

Incoming funding increases actual Player Protection balance and outstanding liability by the same amount. It must not create new eligible surplus.

The tests must also prove:
- an open round's maximum exposure cannot be reserved twice;
- finalized unpaid obligations cannot be double counted as open exposure;
- pending source-side reallocation reservations remain deducted;
- reserved claims are included in aggregate unpaid liabilities exactly once;
- no segment can be reallocated below its protected obligations and buffer.

## 7. Pause matrix tests

- Vault pause blocks a new Game Treasury → Vault → Player Protection funding handoff.
- A paused funding attempt leaves the Game Treasury finalized obligation intact.
- Vault resume permits a later retry of the same still-unfunded settlement.
- Vault pause does not erase, expire or reassign any existing Player Protection liability.
- Vault pause must not disable the separate Player Protection claim path for already-funded liabilities.
- Claim path pause behavior, if any, must be separately specified and tested; it must not accidentally require founder approval for ordinary withdrawals.

## 8. Token and adversarial behavior

- Standard AUC exact transfers succeed.
- Fee-on-transfer token fails exact source/destination delta checks.
- Rebasing or balance-changing token behavior fails closed.
- A token that returns false or reverts causes full rollback.
- A callback-capable malicious token cannot reenter Vault funding or owner budget functions.
- A malicious Game Treasury mock cannot choose arbitrary recipient or amount because the Vault calls only the fixed source and receives only source-stored finalized terms.
- A malicious Player Protection mock cannot redirect the transfer; the Vault destination is immutable and fixed.
- Direct Game Treasury → Player Protection transfer remains blocked by AUC token guard.
- Allowance-based `transferFrom` cannot bypass the direct-segment restriction.
- Vault → Player Protection is permitted only from the Vault address and only through the guarded atomic route.

## 9. Fuzz and invariant testing

Use bounded randomized sequences and invariant handlers for:
- round creation, exposure reservation, stake acceptance and finalization;
- funding success/failure and duplicate attempts;
- multiple players and concurrent settlement IDs;
- owner Vault requests, pending reservations, cancellation and execution;
- pause/resume;
- liability reservation and claim settlement once the separate claim module exists.

Core properties:
1. No settlement ID funds more than once.
2. No liability ID records more than once.
3. No funded liability exists without the exact corresponding AUC balance increase.
4. No Game Treasury obligation is removed unless the exact AUC amount is transferred in the same successful transaction.
5. No successful funding changes the Vault's final AUC balance.
6. No successful funding alters initial segment budget accounting.
7. No player liability is underfunded.
8. No new round opens beyond eligible Game Treasury liquidity.
9. No reallocation consumes open exposure, unpaid obligations, pending reservations or approved buffers.
10. Any revert restores all token and accounting state.

## 10. Test completion gates

Do not enable or deploy real-value functionality until all gates pass:

- actual implementation matches the reviewed interface;
- all existing tests still pass;
- all atomic success, rollback, replay and balance-delta tests pass;
- deterministic randomized and invariant tests pass;
- compiler and static analysis are clean;
- independent contract and game-math security review is complete;
- unresolved randomness, stake custody, paytable, fee and buffer policies are approved and encoded;
- claim authorization and emergency procedures are separately reviewed;
- Sepolia tests are conducted with explicit user approval before any real wallet interaction.

## 11. Current implementation boundary

- This file is a test plan only.
- No mock or production Solidity contract was added by this document.
- No wager, settlement, liability, claim or withdrawal is enabled.
- No Supabase, live game, token supply, wallet, deployment or transaction was changed.

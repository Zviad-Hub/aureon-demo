# AUREON player principal lifecycle — policy and implementation gate

Status: deliberately not implemented. The current contracts protect player stake principal, but do not yet decide how principal is consumed after a normal game result. This document records the exact boundary so that no accounting behavior is silently invented.

## What the contracts currently do

- The Vault forwards the exact stake to Game Treasury and the controller confirms the stake atomically.
- `AureonGameTreasury.recordStakePrincipal` records the player reference, frozen wallet, amount and `HELD` state.
- `availableGameLiquidity` subtracts `HELD + ALLOCATED + REFUNDABLE` principal from the Game Treasury token balance. It fails closed if those protected amounts are not fully backed.
- The end-to-end settlement test now checks the custody partition at funded-win and zero-payable-loss checkpoints: `Game Treasury token balance = protected principal liability + free game liquidity`. It also checks the Player Protection liability identity: `totalFunded = totalClaimed + totalUnpaidLiability`, including after claims are paid.
- The same aggregate `protectedPrincipalLiability()` calculation is now reused when accepting another stake and when releasing a finalized payout, so future `ALLOCATED` or `REFUNDABLE` liabilities cannot be accidentally omitted from those backing checks.
- The positive winnings route uses free Game Treasury liquidity and leaves every principal subledger balance untouched.
- A zero-payable result changes the Controller round to `LOSS_FINALIZED`, but it does not change the principal record. The end-to-end regression test now also verifies that a zero-payable VRF-finalized round cannot enter the winnings funding route, create a Player Protection claim, or move tokens; its stake remains `HELD` and excluded from free liquidity.
- There is no current Game Treasury function that moves a `HELD` principal record to `ALLOCATED`, `REFUNDABLE` or `REFUNDED`. No normal-loss principal is currently counted as free liquidity or company revenue.

This is intentionally conservative: funds do not become spendable merely because a round reached a result.

## Current principal states

| State | Current meaning | Counts as protected? |
|---|---|---:|
| `NONE` | No principal record exists | No |
| `HELD` | Exact player stake recorded; disposition not yet decided | Yes |
| `ALLOCATED` | A policy-authorized allocation is recorded | Yes, until the actual accounting/transfer design is finalized |
| `REFUNDABLE` | A refund is owed to the bound player | Yes |
| `REFUNDED` | Refund was paid and the record is terminal | No |

The `ALLOCATED` and `REFUNDED` states exist in the enum but do not yet have production transition functions. Do not treat their presence as implemented behavior.

## Required policy decisions before coding

1. **Normal losing round:** define whether the player's stake principal is fully consumed, partially allocated, or remains withdrawable. A zero-payable game result alone must not imply a treasury transfer.
2. **Normal winning round:** define what happens to the original stake principal separately from the winnings payable. The current positive payout route does not consume or release that principal.
3. **Void/refund cases:** define the exact eligible conditions (technical outage, missing randomness, chain reorganization, duplicate request, invalid game configuration, or other failure), who can establish them, and what evidence is required.
4. **Refund destination:** refunds must go only to the wallet frozen in the round terms, unless a separate, authenticated wallet-rebinding process is approved.
5. **Fee base and order:** the business policy already states 7% AUREON share from incoming amounts and 7% from winnings, with a 93% player pool and a separate 1% withdrawal fee. The precise meaning of “incoming” (deposit vs stake vs another event), whether the 7% winnings share is calculated before or after the player-pool amount, and rounding/dust treatment remain unspecified. No contract should choose these implicitly.
6. **24-hour accounting:** define cycle boundaries using elapsed 24-hour periods, not local midnight, and specify how entries spanning a cycle are attributed.
7. **Conservation invariant:** every unit of AUC must be in exactly one category: player-held balance, held stake principal, allocated house/company amount, player payout liability, refundable liability, or free game liquidity. Category transfers must be explicit and balanced.

## Safe implementation sequence after policy is frozen

1. Add a controller result query that distinguishes `LOSS_FINALIZED`, `RESULT_FINALIZED` and any approved void state.
2. Add one Vault-only principal disposition entrypoint that reads the frozen round terms and result status; do not accept a caller-selected player, amount or destination.
3. For each disposition, update the per-round state and aggregate counters before or atomically with exact token movement; verify both sender debit and recipient credit.
4. Keep refunds in a separate fully backed liability pool and pay only the frozen wallet. A refund must be single-use and replay-protected.
5. Make any house allocation visible as a separate ledger event and account, not as an unlabelled balance increase.
6. Add full rollback, duplicate, reentrancy, insufficient-backing, concurrent-round and reconciliation tests before connecting the route to game traffic.

## Release gate

Until the policy is frozen and the above routes are implemented and independently reviewed, the current behavior is intentionally conservative: stake principal stays protected and excluded from free Game Treasury liquidity. This may limit available game liquidity, but it avoids silently treating player principal as company revenue or as a payable refund.

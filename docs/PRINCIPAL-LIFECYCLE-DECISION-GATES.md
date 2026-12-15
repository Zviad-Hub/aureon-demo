# AUREON Player Principal Lifecycle — Decision Gates

Status: founder-approved losing-round 93/7 disposition is implemented in the preparation branch; winning, void and refund dispositions remain gated.

## 1. Current on-chain behavior

`enum PrincipalState { NONE, HELD, ALLOCATED, REFUNDABLE, REFUNDED, LOSS_ALLOCATED }`

- The configured Vault is the only caller that can record a stake principal.
- Recording requires the Controller's frozen round terms to be in `OPEN` state and the Game Treasury to hold the exact stake amount.
- The record is bound to the frozen player reference and wallet.
- `HELD` principal contributes to `protectedPrincipalLiability()` and is excluded from `availableGameLiquidity()`.
- `LOSS_ALLOCATED` is reached only after a Controller `LOSS_FINALIZED` zero-payable result and the atomic 93/7 transfer succeeds. It is terminal for that round's principal.
- The loss allocation sends floor(7% of the frozen stake) through the Vault to the fixed Company Treasury; the exact remainder (at least 93%) stays in Game Treasury liquidity. Integer rounding remainder stays in Game Treasury.
- `ALLOCATED`, `REFUNDABLE`, and `REFUNDED` remain reserved for other future policy paths.
- The shared segment base has no outbound token transfer route. The owner cannot sweep held principal.
- A zero-payable `LOSS_FINALIZED` result can be settled once through the Vault's `allocateLosingRound` route; the Game Treasury verifies the frozen player/stake and `HELD` state before the split.
- A positive result funded into Player Protection does not change principal state; winning-round principal disposition remains unresolved and stays `HELD`.
- Void, dispute and refund paths remain locked pending separate rules.

## 2. Existing round lifecycle is not principal lifecycle

The Controller round states (`OPEN`, `STAKE_CONFIRMED`, `RESULT_FINALIZED`, `LOSS_FINALIZED`, `CANCELLED`, `SETTLEMENT_FUNDED`, `DISPUTED`) describe game execution and payout funding.

The principal states (`HELD`, `ALLOCATED`, `REFUNDABLE`, `REFUNDED`, `LOSS_ALLOCATED`) describe ownership/liability treatment of the original stake.

Do not infer a principal transition from a round status:
- `LOSS_FINALIZED` authorizes only the approved 93/7 loss allocation after the explicit Vault settlement call; it does not send the entire stake to the company.
- `SETTLEMENT_FUNDED` does not automatically mean the stake is refundable or distributable.
- `CANCELLED` currently means only an unstaked reservation was cancelled; it is not a staked-round refund path.

## 3. Decisions required before implementing transitions

Keep principal in `HELD` until its applicable disposition rule is approved and documented; the losing-round 93/7 route is the only disposition implemented in this version.

1. **Ordinary losing round:** resolved for this version — 7% of the frozen gross stake to the fixed Company Treasury, 93% remainder to Game Treasury liquidity, with integer floor rounding and one-time atomic settlement.
2. **Ordinary winning round:** does the original stake remain player-owned, become allocated, or follow a different rule? The win payable is currently tracked separately.
3. **Void after stake confirmation:** define objective conditions that make a round refundable (for example, provable system failure, invalid adapter result, or an approved dispute outcome).
4. **Refund recipient:** default to the frozen `playerWallet` unless a narrowly specified recovery process proves that wallet is inaccessible. Do not permit caller-supplied recipient changes.
5. **Timeout and disputes:** define the timeout clock, evidence source, who may open/resolve a dispute, and what happens while disputed.
6. **Chain reorganization / VRF failure:** define finality threshold and recovery path; never refund merely because a callback is delayed while a request remains valid.
7. **Emergency authority:** define whether the founder can authorize a refund, whether a second independent review is required, and what evidence must be recorded. Emergency authority must not create an unrestricted treasury sweep.
8. **Partial allocation/refund:** decide whether allowed at all. If allowed, define minimum units, rounding, replay protection and per-round cumulative caps.

## 4. Required invariants for any future transition

- `protectedPrincipalLiability = totalHeldPrincipal + totalAllocatedPrincipal + totalRefundablePrincipal`; `LOSS_ALLOCATED` is no longer a player principal liability after the exact company transfer and accounting transition.
- For every loss allocation, `gameFundAmount + companyAmount = originalStake`, and `companyAmount = floor(originalStake * 700 / 10_000)`.
- Game Treasury token balance must be at least `protectedPrincipalLiability` after every state change.
- A round's principal amount, player reference and frozen wallet never change.
- A principal transition can happen only once from its expected prior state; no replay or skipped state.
- `REFUNDED` means the exact amount has actually left Game Treasury and reached the frozen wallet in the same transaction as the accounting update.
- Moving principal out of protected liability must never happen before the corresponding token movement and ledger entry.
- No normal game adapter can call principal disposition methods.
- Pauses stop new activity as specified, but must not silently erase funded player claims or principal liabilities.
- Any emergency path is bounded, event-logged, evidence-linked and independently testable.

## 5. Shared implementation approach

When policy is approved, implement the state machine once in the shared Game Treasury/principal ledger. All games continue using the same Controller, Vault, Treasury, Player Protection and principal ledger. A game adapter must never implement its own deposit custody, refund transfer, principal accounting or company allocation.

The adapter integration surface remains limited to immutable game ID/version/rules/configuration metadata; canonical frozen game configuration; maximum player outflow; and deterministic outcome derivation from the verified randomness seed.

Every new game must pass the same common integration suite for exact stake ingress and frozen-wallet binding; no overbooking beyond reserve-backed maximum outflow; no payout above declared exposure; atomic Player Protection funding and claim conservation; zero-payable outcomes; emergency pause behavior; no principal sweep or unauthorized disposition; and duplicate/replay, reentrancy and wrong-caller rejection.

## 6. Safe implementation boundary today

Use the implemented 93/7 route only for a Controller-finalized zero-payable loss. Do not add an owner sweep or bypass the fixed Vault/Company Treasury path. Keep winning-round, void and disputed principal in `HELD` until separately approved. Do not apply this 7% rule to deposits, winning payouts or withdrawals. No real-value deployment or asset movement is authorized by this documentation.

This preserves player principal rather than guessing at financial policy.
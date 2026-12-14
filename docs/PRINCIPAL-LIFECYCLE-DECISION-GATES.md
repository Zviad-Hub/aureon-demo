# AUREON Player Principal Lifecycle — Decision Gates

Status: engineering specification; no new financial disposition is authorized by this document.

## 1. Current on-chain behavior

`enum PrincipalState { NONE, HELD, ALLOCATED, REFUNDABLE, REFUNDED }`

- The configured Vault is the only caller that can record a stake principal.
- Recording requires the Controller's frozen round terms to be in `OPEN` state and the Game Treasury to hold the exact stake amount.
- The record is bound to the frozen player reference and wallet.
- `HELD` principal contributes to `protectedPrincipalLiability()` and is excluded from `availableGameLiquidity()`.
- `ALLOCATED`, `REFUNDABLE`, and `REFUNDED` are reserved enum states; no transition into them is implemented.
- The shared segment base has no outbound token transfer route. The owner cannot sweep held principal.
- A zero-payable `LOSS_FINALIZED` result does not change principal state.
- A positive result funded into Player Protection does not change principal state.
- Thus the principal is conservatively locked until the business/legal treatment is explicitly settled.

## 2. Existing round lifecycle is not principal lifecycle

The Controller round states (`OPEN`, `STAKE_CONFIRMED`, `RESULT_FINALIZED`, `LOSS_FINALIZED`, `CANCELLED`, `SETTLEMENT_FUNDED`, `DISPUTED`) describe game execution and payout funding.

The principal states (`HELD`, `ALLOCATED`, `REFUNDABLE`, `REFUNDED`) describe ownership/liability treatment of the original stake.

Do not infer a principal transition from a round status:
- `LOSS_FINALIZED` does not automatically mean the stake is company revenue.
- `SETTLEMENT_FUNDED` does not automatically mean the stake is refundable or distributable.
- `CANCELLED` currently means only an unstaked reservation was cancelled; it is not a staked-round refund path.

## 3. Decisions required before implementing transitions

Keep all principal in `HELD` until each relevant rule is approved and documented.

1. **Ordinary losing round:** what exact portion of the original stake, if any, may move from `HELD` to `ALLOCATED`? Who receives it and under which accounting entry?
2. **Ordinary winning round:** does the original stake remain player-owned, become allocated, or follow a different rule? The win payable is currently tracked separately.
3. **Void after stake confirmation:** define objective conditions that make a round refundable (for example, provable system failure, invalid adapter result, or an approved dispute outcome).
4. **Refund recipient:** default to the frozen `playerWallet` unless a narrowly specified recovery process proves that wallet is inaccessible. Do not permit caller-supplied recipient changes.
5. **Timeout and disputes:** define the timeout clock, evidence source, who may open/resolve a dispute, and what happens while disputed.
6. **Chain reorganization / VRF failure:** define finality threshold and recovery path; never refund merely because a callback is delayed while a request remains valid.
7. **Emergency authority:** define whether the founder can authorize a refund, whether a second independent review is required, and what evidence must be recorded. Emergency authority must not create an unrestricted treasury sweep.
8. **Partial allocation/refund:** decide whether allowed at all. If allowed, define minimum units, rounding, replay protection and per-round cumulative caps.

## 4. Required invariants for any future transition

- `protectedPrincipalLiability = totalHeldPrincipal + totalAllocatedPrincipal + totalRefundablePrincipal`.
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

Until the decisions in section 3 are resolved: keep `HELD` principal locked; do not add an owner withdrawal/sweep function; do not treat losses as company income; do not automatically refund normal losses; do not invent fee deductions from principal; and do not deploy or move real assets.

This preserves player principal rather than guessing at financial policy.
# AUC Game Treasury Round Accounting Core — Implementation Specification

Status: engineering specification only. This document does not implement or enable wagering, custody, randomness, payout, refunds, or token transfers.

Target branch: `token/auc-sepolia-foundation`

## 1. Purpose and boundary

The current `AureonGameTreasury` is intentionally a locked segment shell. The first implementation unit should be a round-accounting state machine that can reserve worst-case exposure, record an independently verified final result, and maintain an exact payable obligation. It must not transfer AUC or call Player Protection / Vault in this phase.

The accounting core must be testable with deterministic test fixtures while external stake custody, randomness, paytable, fee policy, and production authorization remain disabled.

## 2. Confirmed accounting model

Let all values be unsigned integer AUC base units (18 decimals):

- `G`: actual AUC balance held by Game Treasury.
- `R`: sum of maximum player outflow reserved by all open rounds.
- `O`: sum of exact payable amounts for finalized rounds not yet funded into Player Protection.
- `B_G`: explicitly approved Game Treasury operating buffer.
- `P_G`: source-side amount reserved for a future outbound Vault reallocation request.

The maximum amount available for a new round is:

`available = max(0, G - R - O - B_G - P_G)`

A new round with `maxPlayerOutflow = M` may be opened only when `M > 0` and `M <= available`.

At result finalization, the round's full exposure `M` is removed from `R`; the exact payable amount `A` is added to `O`. Require `A <= M`. The unused amount `M - A` is released only after the result is final and accepted by the configured verifier.

At successful later atomic funding, `O` is reduced by exactly `A`. The Player Protection liability must be created in the same transaction by the separate Vault-mediated flow. This accounting-core phase does not implement that flow.

## 3. Proposed round record

A future implementation may use a compact struct with these logical fields:

- `playerRef`: nonzero opaque player identifier; must not be treated as a wallet.
- `playerWallet`: wallet frozen for this round, nonzero and immutable after stake acceptance.
- `stakeAmount`: recorded stake amount; its custody/return treatment is unresolved.
- `maxPlayerOutflow`: worst-case total AUC outflow attributable to this round, including returned principal if Game Treasury pays it.
- `payableAmount`: exact final player amount owed by Game Treasury; zero for a verified loss.
- `protocolVersion`: identifier for immutable game/paytable/rules version.
- `randomnessRequestId`: opaque verifier reference; exact randomness source unresolved.
- `settlementId`: unique stable identifier derived from chain ID, contract address, round ID and protocol domain.
- `status`: explicit enum state.
- `createdAt` and `finalizedAt`: audit timestamps.
- `funded`: one-way settlement consumption marker; must never be reset.

Do not add speculative fields for fee percentages or jackpot tiers until their calculation basis and rounding are approved. Keep round data sufficient to reconstruct the exposure and final payable from immutable terms and the accepted proof.

## 4. State transitions

Allowed high-level transitions:

- `NONE -> OPEN`: reserve exposure before any accepted stake or game action.
- `OPEN -> STAKE_CONFIRMED`: only after a future trusted stake-custody adapter proves the exact stake. This adapter is not defined yet.
- `STAKE_CONFIRMED -> RESULT_FINALIZED`: only after a future verifier proves a valid result under the stored protocol version; record exact payable and move exposure from `R` to `O`.
- `RESULT_FINALIZED -> SETTLEMENT_FUNDED`: only in the future atomic Game Treasury → Vault → Player Protection operation; not available in this phase.
- `STAKE_CONFIRMED -> LOSS_FINALIZED`: only when a verified final result has zero payable; release exposure after proof finality.
- `OPEN -> CANCELLED`: only before stake acceptance, with exposure released.
- `STAKE_CONFIRMED -> VOID_PENDING_REFUND -> REFUNDED`: intentionally blocked until stake custody and refund authority are specified.
- `ANY_NONTERMINAL -> DISPUTED`: only through a future narrowly scoped dispute process; disputed rounds cannot fund a claim.

No owner-only function may arbitrarily mark a win, set a payable amount, or bypass proof finality. No browser/client request may be treated as proof of stake, randomness, or result.

## 5. Required accounting invariants

1. `R` equals the sum of `maxPlayerOutflow` for all exposure-reserved, not-yet-finalized rounds.
2. `O` equals the sum of exact payable amounts for all finalized, not-yet-funded settlements.
3. Each round reserves exposure at most once.
4. Each round finalizes at most once.
5. Each settlement funds at most once.
6. A final payable is never greater than its reserved maximum.
7. A zero-payable loss creates no player liability.
8. No finalized obligation disappears except through the exact atomic funding receipt or a separately specified, proof-backed cancellation/refund path.
9. A disputed, void, cancelled, unknown, or non-final round cannot be funded.
10. Round wallet, player reference, protocol version, stake and maximum exposure cannot be silently changed after acceptance.
11. All arithmetic is checked integer arithmetic; no floating-point calculations.
12. New exposure cannot consume funds already reserved by open rounds, finalized obligations, approved buffer, or pending reallocation.
13. Reentrancy and callback paths must not permit duplicate state transitions.
14. Pause may stop opening/finalizing new rounds, but must not erase or silently invalidate existing funded player claims.
15. Events and read-only counters must make every accounting transition reconstructible.

## 6. Candidate external surface (not an ABI commitment)

Keep the eventual external surface narrow:

- Open a round with immutable terms and a pre-reserved maximum exposure.
- Confirm stake only through the future custody adapter.
- Finalize a result only through the future proof verifier.
- Cancel an un-staked round.
- Mark a round disputed through the future dispute process.
- Read round details, aggregate exposure, outstanding obligations, buffer and available amount.

Do not expose public functions that accept an arbitrary payout amount or arbitrary recipient from a keeper/browser. A settlement executor should eventually submit only a unique `settlementId`; amount and wallet must be read from the immutable on-chain round record.

## 7. Test plan before any token movement

Unit tests must cover:

- Exact exposure reservation and available-balance calculation.
- Reject zero exposure and exposure above available amount.
- Concurrent rounds cannot overbook the same balance.
- Finalization atomically moves exact amounts from `R` to `O`.
- Reject payable greater than maximum exposure.
- Loss finalization releases exposure without creating `O`.
- Cancelled pre-stake round releases exposure once.
- Reject cancellation after stake acceptance.
- Reject duplicate open/finalize/fund transitions.
- Reject unknown, disputed, void, cancelled, and non-final settlement identifiers.
- Pause behavior and role boundaries.
- Fuzzed sequences preserve `R` and `O` aggregate invariants.
- Malicious verifier/adapter mocks cannot reenter or alter immutable round terms.

A future atomic-funding test suite must separately prove that reducing `O` and creating the exact Player Protection liability are one transaction, with full rollback on any transfer or callback mismatch.

## 8. Decisions that must remain explicit blockers

Do not guess or silently hard-code:

- Stake custody: where stake is held, who receives it, and whether returned principal is a Game Treasury outflow.
- Stake confirmation: on-chain transfer, escrow, or other verifiable custody proof.
- Randomness source, request lifecycle, proof format, finality depth and reorg policy.
- Paytable, game RTP, symbol odds, maximum award, protocol versioning and upgrade policy.
- Whether payable amount is gross or net of any business/jackpot allocation; exact 7% / 93% arithmetic and rounding.
- Whether the 1% withdrawal fee is separate from the 7% company share and its exact base.
- Game Treasury operating buffer `B_G`.
- Void/refund rules and who can authorize a refund.
- Dispute evidence, authority, timeout and appeal process.
- Production roles and any isolated settlement executor / verifier key custody.
- Whether and how sponsored gas will work.

Until these are resolved and independently reviewed, the contract must remain incapable of accepting real wagers or paying players.

## 9. Implementation sequence

1. Implement only the exposure/obligation accounting state machine and read-only views.
2. Add unit, invariant, fuzz and adversarial tests; no ERC-20 transfer calls in this stage.
3. Review the state machine and tests independently.
4. Specify stake custody and randomness adapters as separate interfaces.
5. Integrate the Vault-mediated atomic funding operation only after its own test suite passes.
6. Add Player Protection liability claims only after exact funding and claim authorization are reviewed.
7. Complete independent security audit and Sepolia rehearsal before any real-value deployment.

## 10. Current repository compatibility note

The existing `AureonSegmentBase` intentionally has no outbound transfer function, and the current `AureonGameTreasury` is a locked shell. Preserve that safety boundary during the accounting-core phase. The current Vault has timelocked owner-directed segment allocations; the future settlement handoff is a distinct, exact-amount, atomic path and must not consume normal segment release counters or owner timelock budgets.

No Solidity code, deployment, wallet, token supply, live game, or Supabase configuration is changed by this specification.

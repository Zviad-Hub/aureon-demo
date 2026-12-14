# AUREON — Game Treasury / Player Protection Interface Contract

Status: **DESIGN ONLY — INTERFACE BOUNDARY; NO AUC WAGERS, CLAIMS OR TRANSFERS ENABLED**

This document consolidates the boundary between Game Treasury and Player Protection. It is deliberately an interface specification, not Solidity implementation or approval to enable real-value play. It complements:

- `AUC_GAME_ROUND_EXPOSURE_STATE_MACHINE.md`
- `AUC_GAME_TREASURY_EXPOSURE_ACCOUNTING.md`
- `AUC_ATOMIC_GAME_TO_PLAYER_PROTECTION_FUNDING.md`
- `AUC_PLAYER_PROTECTION_LIABILITY_ACCOUNTING.md`
- `AUC_PLAYER_LIABILITY_STATE_MACHINE.md`
- `AUC_PLAYER_CLAIM_AUTHORIZATION.md`
- `AUC_SOLIDITY_ATOMIC_FUNDING_INTERFACE_DRAFT.md`
- `AUC_ATOMIC_FUNDING_TEST_PLAN.md`

## 1. One-sentence responsibility split

**Game Treasury proves what a finalized round owes; Player Protection records and pays only the exact funded player liability.**

Neither contract may infer the other's accounting state from a token balance, backend row, event log alone, or caller-supplied number.

## 2. Ownership of authoritative state

| Data / decision | Authoritative owner | Must not be authoritative |
|---|---|---|
| Round identity, immutable stake, wallet, game/paytable version, maximum exposure | Game Treasury round record | Browser, admin dashboard, mutable backend row |
| Randomness proof and finalized outcome | Selected independently reviewed proof-verification protocol | Browser grid, admin win flag, ordinary server signature |
| Open-round exposure and finalized unpaid Game obligation | Game Treasury accounting | Player Protection, Vault owner, UI |
| Actual AUC held by each segment | ERC-20 balance at that segment | Cached dashboard balance |
| Funded player liability by player and aggregate | Player Protection liability ledger | DEMO_AUC balance, screenshot, unfinalized game result |
| Claim reservation / consumed claim ID | Player Protection claim state | Backend status alone |
| Whether a payment is complete | Canonical on-chain receipt plus configured finality/reconciliation | Transaction submission, timeout, frontend success toast |
| Segment reallocation eligibility | Source segment's on-chain accounting formula | Vault owner-entered surplus or backend calculation |

## 3. Proposed cross-contract operation boundary

The eventual Game Treasury-to-Player Protection handoff must be one atomic Vault-mediated transaction. The exact Solidity names and parameter encoding are intentionally deferred until the final contracts are designed.

The operation must carry, at minimum:

- unique finalized settlement / round ID;
- player account reference and the wallet frozen when the round was accepted;
- exact AUC amount in integer base units;
- chain ID, AUC token and fixed source/destination contract identity;
- game/paytable/accounting policy version;
- proof/finality reference or verifiable settlement authorization;
- a unique operation nonce / replay-protection key.

The operation must execute these effects atomically:

1. Game Treasury verifies that the round exists, is finalized, is not disputed, has not already funded a player liability, and the amount does not exceed its reserved exposure.
2. The Vault verifies that the source and destination are the fixed Game Treasury and Player Protection segment contracts, and that the token and segment configuration are valid.
3. Game Treasury releases only the exact payable amount under its own accounting rules.
4. AUC moves through the approved Vault-mediated route to Player Protection.
5. Player Protection records the matching per-player and aggregate liability against the pre-bound wallet and source settlement ID.
6. The source settlement ID is marked consumed and the event trail is emitted.

**All six effects succeed or all revert.** No intermediate off-chain status may be treated as funded liability. No direct segment-to-segment transfer may bypass the current token guard.

## 4. Amount and balance invariants

All values are unsigned integer AUC base units (18 decimals); never use floating-point values.

### Game Treasury

Let:

- `G` = actual Game Treasury AUC balance;
- `R` = maximum exposure reserved for all open rounds;
- `O` = finalized obligations not yet atomically transferred/discharged;
- `B_G` = approved Game Treasury operating buffer;
- `P_G` = pending source-side reallocation reservations.

New round exposure `E` is allowed only if:

`G - R - O - B_G - P_G >= E`

Eligible reallocation is never inferred from balance alone:

`eligibleGameSurplus = max(0, G - R - O - B_G - P_G)`

### Player Protection

Let:

- `P` = actual Player Protection AUC balance;
- `L` = aggregate finalized unpaid player liability, including in-flight claim reservations;
- `B_P` = approved Player Protection buffer;
- `R_P` = pending outgoing reallocation reservations.

`eligiblePlayerSurplus = max(0, P - L - B_P - R_P)`

A claim reservation is a lock on an existing liability, not a second liability. It must not be deducted twice.

### Cross-segment conservation

For every successful funding handoff of amount `A`:

- Game Treasury `O` decreases by exactly `A`;
- Game Treasury token balance decreases by exactly `A`;
- Player Protection token balance increases by exactly `A`;
- Player Protection `L` increases by exactly `A`;
- one and only one settlement ID becomes consumed.

There must be no moment, even within a successful transaction, in which the obligation disappears from both ledgers or is counted in both as an unpaid obligation. EVM transaction atomicity must enforce this, not an off-chain compensating job.

## 5. Failure behavior

| Failure | Required result |
|---|---|
| Round not final / proof invalid / finality not met | No funding; exposure remains reserved or follows the published void/refund path |
| Round disputed or already consumed | Revert; no second liability |
| Amount exceeds round exposure or finalized payable amount | Revert |
| Wrong source, destination, token, chain or wallet | Revert |
| Vault configuration or segment binding mismatch | Revert |
| Token transfer or liability write fails | Entire handoff reverts |
| Backend timeout after transaction submission | Reconcile canonical chain state; do not blindly retry |
| Duplicate callback / request | Return or preserve prior result; no duplicate transfer or liability |
| Player Protection underfunded or accounting inconsistent | Block new liabilities and unsafe new wagers; preserve existing liabilities |
| Pause active | Follow explicit pause matrix; never erase reservations or existing player claims |

A timeout is not proof of failure. A backend must reconcile the transaction hash, canonical receipt, claim/settlement IDs and finality before retrying or releasing reservations.

## 6. Read-only interface required for monitoring

Before production use, both segments should expose read-only, independently checkable state sufficient for a dashboard and reconciliation worker.

Game Treasury read-only data:

- actual token balance;
- aggregate open-round exposure;
- finalized unpaid obligations;
- approved buffer and its policy version;
- pending reallocation reservations;
- computed eligible surplus;
- per-round state and immutable terms by round ID.

Player Protection read-only data:

- actual token balance;
- aggregate outstanding liability;
- per-player finalized unpaid liability;
- claim reservation / submitted / paid state by claim ID;
- approved buffer and policy version;
- pending reallocation reservations;
- computed eligible surplus;
- source settlement/deposit IDs already consumed.

Read-only views are for monitoring; they do not authorize a transfer or substitute for transaction-level validation.

## 7. Events and reconciliation

Every state-changing operation must emit enough information to reconcile without treating events as the sole source of truth. At minimum include unique round, settlement, liability, claim or reallocation ID; exact amount; source and destination; player reference; policy version; and resulting state.

A reconciliation worker must compare contract storage, token balances, canonical receipts and the off-chain ledger. Any unexplained difference, duplicate source ID, reorganization, unexpected token movement or reserve insolvency must fail closed for new commitments and alert operators. It must never invent a liability or repair a mismatch by moving funds between segments.

## 8. Decisions still required before implementation

The interface cannot be implemented safely until the following are settled and independently reviewed:

1. Verifiable randomness protocol, proof format, finality, reorganization and timeout/void/refund policy.
2. Stake custody and principal-return model; stake principal must not be treated as free reserve liquidity.
3. Immutable paytable, maximum payout/exposure per stake and game-version migration policy.
4. Exact 7% incoming / 7% winnings / 93% player allocation bases, calculation order, rounding and jackpot carve-out.
5. Game Treasury and Player Protection buffer values and governance/change policy.
6. Automatic claim-signing key custody, limits, rotation, revocation and incident response. Ordinary player withdrawals must not require founder or routine admin approval.
7. Chain-specific finality and independent contract, game-math and security review.

## 9. Current implementation boundary

- Game Treasury and Player Protection remain locked-balance shells.
- No real AUC round, exposure reservation, settlement, liability creation, claim, payout or segment outflow is enabled.
- Existing game balances and withdrawals remain DEMO_AUC and are not real AUC liabilities.
- No contract is deployed to Sepolia or Mainnet.
- This specification does not change the live game, Supabase, token supply or wallet state.

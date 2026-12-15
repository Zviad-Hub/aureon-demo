# AUREON Game Treasury — Exposure Accounting and Reallocation Gate

Status: **DESIGN SPECIFICATION ONLY — NO AUC GAME OR SEGMENT OUTFLOW IS ENABLED**

## 1. Purpose and boundary

This document defines how the Game Treasury may prove that an amount is genuinely unencumbered before any future Vault-mediated reallocation. It is an implementation and test specification, not deployed functionality, an audit, a game-math approval or permission to accept AUC wagers.

The current `AureonGameTreasury` is a locked-balance shell. It has no round ledger, exposure reservation, settlement, payout, outbound transfer or reallocation-surplus view. Its eligible reallocation amount is therefore **zero**. The Vault must not infer surplus from token balance alone.

## 2. Required accounting buckets

All values are unsigned integer AUC base units (18 decimals). The Game Treasury must maintain distinct, independently queryable totals:

- **Liquid balance (G):** actual AUC balance held by the Game Treasury contract.
- **Open-round exposure (R):** sum of maximum payable exposure reserved for all rounds that have not reached a terminal state.
- **Finalized unpaid obligations (O):** Game Treasury obligations that have become final but have not yet been successfully discharged or atomically transferred into the Player Protection Reserve.
- **Operational buffer (B):** separately approved minimum liquidity buffer. It is policy-configured and cannot be silently reduced as part of a reallocation request.
- **Pending reallocation reservation (P):** amount already reserved against eligible surplus by accepted, not-yet-executed Vault reallocation requests.

The same economic obligation must exist in exactly one bucket at a time. In particular, once a player win is atomically recorded as a Player Protection liability, it must be removed from Game Treasury's O in the same transaction. It must not be counted twice or disappear between ledgers.

## 3. Core solvency and eligibility equations

Before accepting a new round with maximum possible exposure E:

`G - R - O - B - P >= E`

If the inequality is false, the round must be rejected **before the player's stake is accepted**. The exposure reservation and round-open transition must be atomic, so concurrent requests cannot reserve the same liquidity.

The maximum amount that may be considered for a new reallocation request is:

`eligibleSurplus = max(0, G - R - O - B - P)`

A request for amount A is valid only when `A > 0` and `A <= eligibleSurplus`. This is a conservative ceiling, not an instruction to transfer. The Vault must also check destination capacity, source identity, request status, timelock and all global accounting invariants.

The source must reserve A immediately when the Vault accepts the request. A second request must calculate surplus after that reservation. Cancellation releases P exactly once. Successful execution decreases the source's token balance and reservation atomically; any failed leg reverts the entire transaction.

## 4. Round lifecycle effects on the buckets

| Event | Required accounting effect |
|---|---|
| Open round accepted | Increase R by its immutable maximum exposure; do not accept if the solvency equation fails. |
| Round loses / finalizes with no payable award | Release that round's R exactly once after proof and finality checks. |
| Round wins / finalizes | Convert the payable amount into O, while releasing only the unused portion of the round's reserved exposure. |
| Player liability funded in Player Protection | In one atomic cross-contract operation, transfer the exact payable amount and record the matching Player Protection liability; reduce O only if the transfer and liability record both succeed. |
| Valid void/refund | Follow the published refund path; keep all required funds reserved until refund completion. |
| Duplicate callback / retry | Return the prior result; no bucket changes a second time. |
| Reorg or proof failure | Do not release exposure or erase obligations until the defined finality/void procedure completes. |

The implementation must define whether the player's stake is held by Game Treasury, escrowed elsewhere, or settled through another approved model. The accounting equations must match that custody model; stake principal must not be mislabelled as free reserve liquidity.

## 5. Reallocation request and execution rules

1. Only the founder-controlled Vault owner may create or cancel a reallocation request.
2. Source and destination must be two different members of the fixed four-segment enum. No arbitrary address is accepted.
3. The source segment computes eligibility from its own on-chain ledger. The Vault must not accept a caller-supplied surplus figure.
4. On request creation, the source reserves the exact amount so parallel requests cannot reuse it.
5. Normal delay is 48 hours. Emergency delay is 10 minutes and the emergency amount is capped at 1,000,000 AUC **per request**.
6. Emergency mode changes the delay and applies the cap only. It never bypasses exposure, liabilities, buffers, earmarks, destination capacity, pause state or source reservation checks.
7. On execution, funds move source segment -> Vault -> fixed destination in one transaction. Both legs must succeed or all state and token transfers revert.
8. The event log must identify request ID, source, destination, amount, emergency flag, creation time and execution time. The pre-signing confirmation must display both segment balances, protected buckets, eligible surplus, pending reservations and projected balances.
9. Owner cancellation before execution releases the source reservation exactly once and moves no funds.
10. No reallocation may mint AUC, change the one-time Vault budget, or create a claim on funds that are already reserved elsewhere.

## 6. Fail-closed behavior

- If any accounting bucket is unavailable, inconsistent, stale under the specified update model, or overflows its expected bounds, eligible surplus is zero and the request reverts.
- If the token balance is below R + O + B + P, new rounds and reallocation requests stop; existing claims and refunds remain recorded and recoverable.
- A paused source or Vault cannot create or execute a reallocation.
- An emergency request is not a substitute for a global game pause or a way to override a protected obligation.
- The present contract shell exposes none of the required buckets. Until the accounting implementation and independent review exist, its eligibility must remain zero and no outbound method may be added that allows an owner to assert an arbitrary amount is surplus.

## 7. Required tests before enabling Game Treasury outflow

### Unit and integration tests
- Exact-boundary acceptance: available liquidity equals E; reservation succeeds and leaves zero free liquidity.
- One base unit over the boundary: request is rejected before stake acceptance.
- Multiple concurrent round openings cannot over-reserve the same balance.
- Round win, loss, void, refund and retry update R and O exactly once.
- A finalized win cannot be removed from O unless the Player Protection liability and matching token movement succeed atomically.
- A failed token transfer or failed destination accounting call rolls back both contracts.
- Pending reallocation reservations reduce eligible surplus; cancellation restores only the exact reservation.
- A second reallocation cannot reuse the first request's reserved amount.
- Emergency mode cannot exceed 1,000,000 AUC per request and cannot bypass solvency checks.
- Reorg, expired randomness, invalid proof, pause and signer-compromise scenarios fail closed.

### Invariants and fuzzing
For every generated sequence of opens, finalizations, refunds, claims and reallocation request/cancel/execute operations:

- `R` equals the sum of maximum exposures for all open rounds.
- `O` equals the sum of finalized Game obligations not yet discharged or transferred to Player Protection.
- `P` equals the sum of live source-side reallocation reservations.
- `G >= R + O + B + P` whenever new rounds or reallocation are permitted.
- No round, obligation or reallocation request is counted, released, paid or cancelled more than once.
- AUC held by Player Protection is never included in G or Game Treasury eligible surplus.
- Every state transition is traceable to one unique round or reallocation ID.

## 8. Dependencies that must be settled before code

- Immutable paytable version, exact maximum payout per accepted stake and game-version migration rules.
- Stake custody and refund model, including failed deposits and partially completed transfers.
- Independently reviewed randomness and finality/timeout protocol.
- Authoritative settlement signer/custody, key rotation, revocation and emergency pause model.
- Buffer-setting policy and who can change it, with delay and event logging.
- Atomic integration with Player Protection's liability ledger.
- Independent contract, game-math and economic review.

## 9. Current status

No AUC wager, exposure reservation, AUC payout, player claim, randomness verification or segment reallocation is implemented. The existing game remains DEMO_AUC-only. This document does not alter live game behavior or authorize Sepolia/Mainnet deployment.

# AUREON Jackpot Campaign and Award State Machine

Status: **IMPLEMENTATION SPECIFICATION — DESIGN ONLY; NO JACKPOT CLAIM OR PAYOUT IS ENABLED**

This document defines the lifecycle and accounting invariants for separately funded jackpot campaigns. It complements `AUC_JACKPOT_TREASURY_RULES.md`. It does not choose a randomness provider, create an award signer, or authorize a payout.

## 1. Immutable campaign record

Before a campaign can become active, its canonical record must bind:

- unique campaign ID and immutable version;
- chain ID, AUC token and Jackpot Treasury contract;
- exact prefunded earmark in integer AUC base units and funding transaction;
- authorized game deployment, game/paytable version and randomness protocol version;
- qualifying combination and all eligibility conditions;
- published odds methodology, award amount or deterministic prize schedule;
- start/end conditions, claim deadline, maximum award count and aggregate cap;
- rules/document hash and publication timestamp.

A campaign version cannot be edited after activation. A changed prize, odds, rule, eligible game, or cap requires a new version and applies only to future eligible rounds. A campaign cannot activate until its earmark is confirmed on the selected chain and the earmark accounting is recorded.

## 2. Campaign state machine

- `DRAFT`: being prepared; no public eligibility.
- `FUNDED`: the exact earmark is confirmed and reconciled.
- `ACTIVE`: published rules are in force and qualifying rounds may occur.
- `CLOSING`: no new qualifying rounds are accepted; existing eligible rounds and claims are reconciled.
- `CLOSED`: all claim windows are resolved and remaining earmark disposition is explicitly recorded.
- `CANCELLED`: cancelled only under the campaign's pre-published cancellation terms. Funds remain earmarked until the permitted refund/disposition is completed and verified.

A campaign must never transition to ACTIVE with insufficient funding. A campaign cannot be reopened by editing its terms; a new version is required.

## 3. Per-award state machine

- `CANDIDATE`: a round appears to meet the published combination; no award is yet payable.
- `PROOF_VERIFIED`: authorized game source, randomness proof, round identity, rules version and deterministic outcome have been validated.
- `ADMIN_REVIEW`: evidence is awaiting an authorized reviewer. The reviewer may approve or reject eligibility only.
- `APPROVED`: the evidence meets the pre-published criteria; recipient and prize amount remain fixed.
- `CLAIM_RESERVED`: the exact award amount is atomically reserved against the campaign's remaining earmark and a unique claim ID is assigned.
- `SUBMITTED`: payment transaction is recorded but not yet final.
- `PAID`: chain finality policy is met and receipt verification confirms the expected token, contract, recipient, amount and claim ID.
- `REJECTED`: reviewer records a reason; evidence is retained and no payment is authorized.
- `EXPIRED`: the claim deadline passes without a valid submitted transaction, subject to on-chain reconciliation before releasing its reservation.
- `DISPUTED`: claim is frozen pending a documented resolution; it cannot be reissued or redirected.

A failed transaction may return to CLAIM_RESERVED only after its failed receipt and on-chain claim state are verified. A timeout, dropped transaction or backend error is not proof that payment failed.

## 4. Earmark invariants

For each campaign, maintain separate values:

- `E`: original confirmed earmark;
- `P`: amounts reserved for live claims;
- `D`: amounts paid and finalized;
- `U`: uncommitted remainder.

At all times:

`P + D <= E`

and

`U = E - P - D`

A new award reservation is permitted only if the entire award amount is no greater than `U`. Reservation and decrement of available campaign capacity must be atomic. A cancelled, expired or rejected claim releases only its own reservation, exactly once, after chain reconciliation confirms it was not paid. Paid amounts can never be restored to available campaign capacity.

Campaigns must also enforce the maximum number of awards and maximum aggregate payout, even if the raw earmark balance is larger. Direct donations or additional funding do not silently increase the published prize or cap.

## 5. Evidence and administrator separation

The proof must bind at least chain ID, authorized game source, round ID, player wallet, stake, paytable version, campaign version, randomness request/proof, exact qualifying outcome and unique claim ID.

The administrator may inspect and attest that the evidence satisfies the published rules. The administrator must not:
- create a candidate award without valid evidence;
- change the round result, qualifying combination, odds or prize;
- substitute the player wallet;
- increase a prize or campaign cap after activation;
- override proof verification, replay protection or earmark limits.

The reviewer role should be distinct from the randomness/game-result authority. All decisions must include reviewer identity, timestamp, reason code and evidence hash. A rejection is retained for audit and cannot be silently overwritten by a later approval; a formal appeal/resolution creates a linked record.

## 6. Payment and reconciliation

The payment contract must update claim state and campaign accounting before the ERC-20 transfer, under a reentrancy guard. If the transfer fails, the whole transaction must revert. Recipient must be the independently verified wallet frozen into the proof/claim; there is no arbitrary recipient field at approval time.

The backend must verify the successful receipt and finality before marking PAID. It must reconcile campaign earmarks, live reservations, paid awards, on-chain consumed claim IDs and actual Jackpot Treasury token balance. Any unexplained mismatch pauses new awards and alerts operators; it must not draw from Player Protection, Game or Company funds.

## 7. Required tests

- campaign cannot activate before full prefunding and confirmed funding receipt;
- activated campaign terms cannot be changed;
- award with invalid or wrong-version randomness proof is rejected;
- administrator cannot fabricate a result or alter recipient/prize;
- duplicate round, claim ID, nonce or proof cannot pay twice;
- concurrent awards cannot exceed earmark, award count or aggregate cap;
- cancellation/rejection/expiry releases only its own reservation once;
- failed token transfer rolls back payment state;
- wrong chain, token, treasury, game source, campaign version or recipient reverts;
- dropped/replaced transactions and chain reorganizations are reconciled before retry;
- fuzz/invariant tests maintain `reserved + paid <= earmark` under all interleavings;
- paused/closed campaigns cannot accept new candidates.

For the canonical treasury balance, campaign commitment, approved unpaid-award and reallocation-reservation accounting, see [Jackpot Campaign Accounting and Reallocation Gate](./AUC_JACKPOT_CAMPAIGN_ACCOUNTING_AND_REALLOCATION.md).

## 8. Explicit non-goals

This specification does not choose the VRF/commit-reveal provider, set jackpot odds or prize amounts, define the four proposed prize tiers, encode the 1% allocation idea, or determine how expired funds may later be used. Those require separate technical and economic decisions. No current DEMO_AUC result is automatically eligible for a real AUC jackpot.

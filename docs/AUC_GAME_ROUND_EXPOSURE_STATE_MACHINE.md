# AUREON Game Treasury — Round Exposure State Machine

Status: **IMPLEMENTATION SPECIFICATION — DESIGN ONLY; NO AUC WAGERS OR PAYOUTS ENABLED**

This specification turns the Game Treasury liquidity requirements into a testable round lifecycle. It does not choose a randomness provider or authorize real-value play.

## 1. Round identity and immutable terms

Before a wager can be accepted, the system must create a canonical round record binding:

- globally unique `roundId`;
- player account reference and verified player wallet;
- chain ID, AUC token and Game Treasury contract;
- exact stake and maximum payable exposure in token base units;
- game, paytable and rules version;
- randomness request / commitment reference and defined timeout policy;
- creation time, expiry and unique nonce;
- status and append-only transition history.

The wallet, stake, paytable version and maximum exposure cannot be changed after the round is opened. A wallet relink applies only to future rounds.

## 2. State machine

1. `CREATED` — terms are assembled server-side but no player funds have been accepted.
2. `EXPOSURE_RESERVED` — the Game Treasury atomically reserves the round's maximum possible payout. The reservation is unique to this round.
3. `STAKE_CONFIRMED` — the exact stake is received/confirmed under the selected deposit model. If stake confirmation fails, the round cannot proceed.
4. `RANDOMNESS_PENDING` — the round is committed to the selected verifiable randomness protocol. The result cannot be selected or changed by the browser or operator.
5. `RESULT_FINALIZED` — the proof and deterministic paytable calculation are validated. The exact outcome and payout are immutable. A payable win converts the round's reserved maximum exposure into an exact finalized unpaid Game Treasury obligation: decrease `R` by the full reserved maximum and increase `O` by the exact payable amount; the unused difference becomes free only after finality.
6. `SETTLEMENT_FUNDED` — the exact payable obligation is atomically transferred through the fixed Vault path into Player Protection, and the matching player liability is recorded in the same transaction. Game Treasury `O` decreases by exactly that amount; Player Protection liability increases by the same amount.
7. `LOSS_FINALIZED` — a verified final loss has no payable award; release the round's exposure exactly once after proof and finality checks.
8. `VOID_PENDING_REFUND` — a defined timeout or protocol failure has occurred and the round is awaiting the pre-published refund procedure. Keep all required refund funds protected.
9. `REFUNDED` — the exact stake refund is confirmed and the round is terminal; release any remaining reservation exactly once.
10. `CANCELLED` — cancellation before stake acceptance only; no wager or payout liability exists.

No transition may skip the proof, finality or accounting checks. A round that has accepted a stake must never be silently deleted or treated as cancelled.

## 3. Exposure invariant

For every open round, reserve its worst-case payable exposure, not an average expected payout.

Let:
- `G` = actual liquid AUC balance held by Game Treasury;
- `R` = sum of maximum payout exposure reserved for all open rounds;
- `O` = finalized Game Treasury obligations not yet discharged;
- `B` = any separately approved operating buffer.

A new round may reserve exposure `E` only if, after subtracting all accepted pending source-side reallocation reservations `P`:

`G - R - O - B - P >= E`

All values are integer token base units. The check and reservation must be atomic. If the inequality is false, reject the wager before taking the player's stake. Never borrow from Player Protection, Jackpot or Company segments to satisfy it.

The precise definition of `G`, `O` and `B` must account for the selected settlement model and must not double-count a player liability already transferred to Player Protection.

## 4. Settlement and replay protection

- Each `roundId` may be opened and settled once.
- An exact retry returns the already-recorded state/result; it never charges or pays again.
- Reusing a round ID with a different player, wallet, stake, game version, randomness reference or result must revert.
- The settlement proof must bind chain ID, contract address, round ID, immutable terms, result and payout.
- A payout cannot exceed the round's reserved maximum exposure.
- A finalized win creates a Game Treasury unpaid obligation first; only the atomic Vault handoff creates the Player Protection liability. A loss releases exposure only after proof and finality.
- The funding handoff marks its unique settlement ID consumed before external token interactions; failed external calls revert the full transaction. The round remains finalized but unfunded unless the atomic handoff succeeds.
- Expired or timed-out randomness requests follow a published deterministic void/refund policy. The operator cannot reroll until a preferred result appears.

## 5. Randomness trust boundary

A server signature authenticates a statement; it does not prove the game was fair. Before implementation, choose and independently review one protocol (for example, an appropriate VRF integration or a commit-reveal construction). Specify request fees, confirmation/finality policy, unavailable-provider behavior, proof validation, operator manipulation resistance and recovery from chain reorganization.

Do not ship a fallback that lets an owner or administrator supply an arbitrary winning grid. If a proof cannot be verified, the round must follow the published void/refund path.

## 6. Required tests

- insufficient liquidity rejects a round before stake acceptance;
- concurrent round openings cannot reserve the same liquidity;
- maximum exposure, aggregate exposure and buffer invariants hold under fuzzing;
- duplicate round creation or settlement cannot charge or pay twice;
- changed terms under an existing round ID revert;
- wrong chain, contract, player wallet, game version, proof or nonce reverts;
- payout above reserved exposure reverts;
- randomness timeout, provider failure and reorganization follow the exact void policy;
- failed token transfer rolls back state;
- settled obligations cannot be counted both in Game Treasury and Player Protection;
- pausing new rounds does not erase open rounds, reservations or player liabilities.

## 7. Explicit non-goals

This document does not define token economics, exact paytable probabilities, stake custody/escrow model, randomness provider, operational buffer size, or legal eligibility. It does not turn current DEMO_AUC rounds into AUC rounds. No AUC game round may be accepted until those dependencies are specified, implemented and independently reviewed.

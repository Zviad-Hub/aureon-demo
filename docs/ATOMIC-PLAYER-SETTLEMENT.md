# Atomic Player Settlement Route — Foundation Specification

Status: implemented in the foundation contracts and covered by automated tests. Not production-ready.

## Existing foundation

- The round controller freezes the player reference, player wallet, payable amount, rules hash and lifecycle status.
- The Game Treasury records stake principal separately and reports liquidity net of protected principal.
- The Player Protection Reserve accepts funded claims only from the configured Vault and pays the exact gross amount to the wallet frozen in each claim.
- The Treasury Vault has fixed segment recipients and exact token-delta checks for its existing reserve release and stake-ingress paths.

## Required positive-payout transaction

A positive finalized payout is funded in one EVM transaction by the public `AureonTreasuryVault.fundPlayerSettlement(roundId)` entry point. The caller cannot select a recipient or amount:

1. Vault reads `getSettlementTerms(roundId)` from its one-time configured controller.
2. Vault requires nonzero player reference, nonzero frozen player wallet, nonzero exact payable amount, and status `RESULT_FINALIZED` (enum value 3). Caller-supplied recipient or amount is never trusted.
3. Vault derives a unique claim ID, e.g. `keccak256(abi.encode(address(this), roundId))`, and rejects an already-funded round/claim.
4. Game Treasury independently verifies the same frozen controller terms, the caller is its configured Vault, the round is `RESULT_FINALIZED`, and the amount is exact. It also checks free liquidity after excluding all held, allocated and refundable principal.
5. Game Treasury transfers the exact amount to the fixed Vault. Because the AUC token prohibits direct segment-to-segment transfers, the Vault then forwards that amount to the fixed Player Protection segment. Both sides of both token movements are checked with exact balance deltas.
6. Vault asks Player Protection to record the claim using the frozen player reference, wallet, round ID, rules hash and exact amount. The reserve verifies its actual balance covers all unpaid liabilities after adding this claim.
7. Vault calls the controller's Vault-only `markSettlementFunded` transition. The controller/ledger verifies status is `RESULT_FINALIZED` and the exact amount equals the frozen payable amount, then clears that round's outstanding obligation.
8. Emit one settlement event linking round, claim, wallet, amount and rules hash.

All calls and token movement occur in this single transaction. Any failed check reverts every transfer and state change. No allowance is needed. The Vault and Game Treasury are bound to the same one-time configured controller; configuration rejects a mismatch. No owner override, arbitrary recipient, caller-supplied payout amount, partial claim, or unlimited approval is permitted.

## Losses and principal

A zero-payable loss is not a Player Protection claim and must not enter the positive-payout route. The player's deposited principal remains governed by the separate Game Treasury principal ledger. This route must not silently consume, refund, allocate, or reclassify principal. A separate, explicit and tested principal policy is required before any such transition is implemented.

## Required tests before integration is considered complete

- Positive finalized payout funds exactly one claim and clears exactly one obligation.
- Non-finalized, loss-finalized, zero-amount, unknown-round, duplicate-round and wrong-controller calls revert.
- Frozen wallet, player reference, rules hash and amount cannot be substituted by caller input.
- A transfer-fee/rebasing/nonstandard token or any unexpected sender/recipient balance delta reverts.
- Insufficient free Game Treasury liquidity (after protected principal) reverts.
- Insufficient Player Protection backing reverts.
- Reentrancy and replay attempts fail.
- Injected failure at each step reverts token balances, claim state, round status and aggregate liabilities to their pre-call values.
- Two independent finalized rounds can be funded without one consuming the other's reserved obligation or protected principal.


## Current automated coverage (2026-12-14)

- `test/AureonSettlementEndToEnd.test.js` exercises the real `AureonGameRoundController`, adapter registry, Game Treasury, Treasury Vault and Player Protection Reserve. It opens a round, funds stake through the Vault, finalizes a positive payable, atomically funds the claim, clears the controller obligation, and lets only the frozen player wallet claim.
- `test/AureonTreasuryVault.test.js` separately covers insufficient free liquidity when Game Treasury balance consists only of protected principal, duplicate settlement attempts, and full rollback when the final controller funding transition fails.
- The real-controller positive path and the full contract suite passed in GitHub Actions: 115 passing tests.
- The end-to-end test now opens and stakes two separate player rounds before finalizing either; it finalizes and funds both obligations, verifies two independently bound claims, and pays each frozen wallet. This exercises concurrent outstanding rounds and out-of-order settlement at the real-controller level.
- Remaining test gaps: failure injection at each intermediate external-call boundary, explicit insufficient Player Protection backing, concurrent independent real-controller settlements, and adversarial/nonstandard ERC-20 behavior. These remain release blockers, not assumed guarantees.

## Separate production gates

This specification does not supply verified VRF proof/finality, principal allocation/refund policy, dispute and outage policy, audited token behavior, deployment configuration, or legal/compliance review. The current randomness-verifier role remains a trusted integration boundary, not an on-chain VRF proof verifier. This foundation is not production wagering infrastructure and must not be deployed for real-value play.

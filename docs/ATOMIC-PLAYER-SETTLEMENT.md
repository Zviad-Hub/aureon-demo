# Atomic Player Settlement Route — Foundation Specification

Status: design specification only. No payout route is implemented by this document.

## Existing foundation

- The round controller freezes the player reference, player wallet, payable amount, rules hash and lifecycle status.
- The Game Treasury records stake principal separately and reports liquidity net of protected principal.
- The Player Protection Reserve accepts funded claims only from the configured Vault and pays the exact gross amount to the wallet frozen in each claim.
- The Treasury Vault has fixed segment recipients and exact token-delta checks for its existing reserve release and stake-ingress paths.

## Required positive-payout transaction

A positive finalized payout must be funded in one EVM transaction, orchestrated only by the fixed Treasury Vault:

1. Vault reads `getSettlementTerms(roundId)` from its one-time configured controller.
2. Vault requires nonzero player reference, nonzero frozen player wallet, nonzero exact payable amount, and status `RESULT_FINALIZED` (enum value 3). Caller-supplied recipient or amount is never trusted.
3. Vault derives a unique claim ID, e.g. `keccak256(abi.encode(address(this), roundId))`, and rejects an already-funded round/claim.
4. Vault asks the fixed Game Treasury segment to transfer exactly the frozen payable amount directly to the fixed Player Protection segment. Game Treasury must independently verify the controller terms, the caller is its configured Vault, the destination is the Vault's configured Player Protection recipient, and post-transfer free liquidity remains backed after excluding all protected principal. Verify both token balance deltas exactly.
5. Vault asks Player Protection to record the claim using the frozen player reference, wallet, round ID, rules hash and exact amount. The reserve must verify its actual balance covers all unpaid liabilities after adding this claim.
6. Vault calls the controller's Vault-only settlement-funded transition. The controller/ledger verifies status is `RESULT_FINALIZED` and the exact amount equals the frozen payable amount, then clears that round's outstanding obligation.
7. Emit one settlement event linking round, claim, wallet, amount and rules hash.

All calls and token movement occur in this single transaction. Any failed check reverts every transfer and state change. No allowance is needed: the Game Treasury performs its own fixed-destination transfer. No owner override, arbitrary recipient, caller-supplied payout amount, partial claim, or unlimited approval is permitted.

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

## Separate production gates

This specification does not supply verified VRF proof/finality, principal allocation/refund policy, dispute and outage policy, audited token behavior, deployment configuration, or legal/compliance review. The current randomness-verifier role remains a trusted integration boundary, not an on-chain VRF proof verifier. This foundation is not production wagering infrastructure and must not be deployed for real-value play.

# AUREON security review checkpoint — 2026-12-14

Status: internal code review of the current Sepolia foundation branch. This is not an independent audit, formal verification, or deployment approval.

## Reviewed components

- `AureonToken.sol`
- `AureonTreasuryVault.sol`
- `AureonSegmentBase.sol`
- `AureonGameTreasury.sol`
- `AureonPlayerProtectionReserve.sol`
- `AureonGameRoundController.sol`
- `AureonGameRoundLedger.sol`
- `AureonVrfRandomnessConsumer.sol`
- Related unit and end-to-end tests.

## Controls verified in code

1. **Fixed token supply:** constructor mints 100,000,000 AUC exactly once (18 decimals); no public mint function, owner mint role, tax, pause or upgrade path exists in the token.
2. **Vault-first allocation:** the token requires a deployed Vault contract and reads its four fixed segment recipients at construction. Ordinary wallets cannot transfer directly to protected segment addresses; only the Vault can fund those segments.
3. **Vault release discipline:** segment budgets are configured once, recipients prove reciprocal Vault/token configuration, pending requests reserve funds, ordinary releases have a 48-hour delay, emergency release is Game-only and capped at 1,000,000 AUC with a 10-minute delay. Exact sender debit and recipient credit are checked.
4. **Stake ingress:** the Vault verifies frozen player, amount and OPEN status, requires exact allowance, checks exact token deltas, records principal and confirms the stake atomically.
5. **Player protection:** only the configured Vault can create fully backed claims. The claim binds the player wallet and gross amount; only that wallet can claim once. The claim path is non-reentrant and verifies exact reserve debit and wallet credit. Fee-on-transfer behavior reverts atomically in tests.
6. **Winnings route:** finalized payable amounts are sourced from the Controller, paid only from free Game Treasury liquidity, routed through the Vault to Player Protection, recorded as a claim, and cleared from the Controller in one atomic transaction. The end-to-end test covers two concurrent players and out-of-order VRF fulfillment.
7. **Regression coverage:** Player Protection tests cover wrong claimant, duplicate claim, backing failure, fee-on-transfer rollback, independent liabilities and owner sweep prohibition. Vault and token tests cover release timing, segment budgets, pause, direct-transfer blocking and fixed supply.

## Important limits and unresolved risks

- **No independent audit:** this code review is not a substitute for specialist Solidity/security review, formal verification, or a live testnet rehearsal.
- **Principal lifecycle is incomplete:** normal losing and winning rounds leave original stake principal in `HELD`. No transition to `ALLOCATED`, `REFUNDABLE`, or `REFUNDED` is implemented. Do not treat a losing stake as company revenue or as automatically refundable.
- **Fee policy is not executable yet:** the 7% company share, 93% player pool, separate 1% withdrawal fee, and 24-hour accounting cycle still need exact bases, order, rounding, dust and cycle-attribution rules.
- **Zero-payable results:** the Controller marks a zero-payable result as `LOSS_FINALIZED`, but no principal disposition route exists. This is a deliberate policy gate, not a completed payout lifecycle.
- **VRF coordinator authority:** Chainlink's inherited VRF consumer base allows the owner (and current coordinator) to change the coordinator. Protecting the owner key and formally approving coordinator-change governance is a critical trust boundary.
- **VRF test limitation:** local mock-coordinator tests exercise request routing and callback flow; they do not verify Chainlink cryptographic proofs or prove live Sepolia fulfillment.
- **Operational setup absent:** no VRF subscription has been created or funded, no consumer has been deployed or authorized on a live subscription, and no live request has been fulfilled.
- **Emergency authority:** Vault owner can pause/resume and request budgeted transfers subject to the delays and fixed recipients. The owner key is therefore a critical operational control and must be secured before any live-value use.
- **Controller trust roles:** operator, custody verifier, randomness verifier and owner configuration are trusted boundaries. They need a complete operational key/incident policy before real-value operation.
- **Not production wagering infrastructure:** current contracts must not be used for real-value play or promoted as audited/production-ready.

## Next safe engineering sequence

1. Finish a separate review of adapter outcome derivation and maximum-player-outflow bounds.
2. Specify and implement the principal disposition/refund state machine only after the accounting policy is explicit.
3. Freeze fee calculation bases, ordering, rounding and 24-hour cycle attribution; then implement reconciliation invariants and tests.
4. Add explicit operational pause/incident behavior across Controller, VRF consumer, Vault and payout routes.
5. Prepare (but do not execute) a Sepolia deployment and VRF subscription checklist; verify current official Chainlink network parameters at execution time.
6. Require independent audit and informed approval before any deployment, subscription funding, minting, signing or live-chain transaction.


## Emergency pause scope update

- The Round Controller now has an owner-controlled emergency pause that blocks only creation of new rounds.
- Already-opened rounds can still receive their exact stake confirmation, VRF fulfillment, and finalization while paused. This avoids trapping already-committed players solely because new play has been halted.
- The Controller pause does not replace the Treasury Vault pause. The Vault separately blocks new stake ingress, segment release requests/execution, and payout funding while paused.
- Player Protection claims remain independently callable; the Vault pause does not freeze an already-funded player claim.
- This is a deliberately split incident-control model, not a single global circuit breaker. Operational procedures must pause both Controller and Vault when an incident requires both new rounds and new stake ingress to stop. Existing-round resolution and funded player claims remain enabled.
- A regression test covers pause authorization, rejection of new rounds, successful finalization of a pre-existing round, and resumption after review.

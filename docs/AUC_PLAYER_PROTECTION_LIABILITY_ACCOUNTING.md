# AUREON Player Protection Reserve — Liability Accounting and Solvency

Status: **PARTIALLY IMPLEMENTED — BASIC VAULT-FUNDED CLAIM LEDGER AND PLAYER CLAIM EXIST; FULL PRODUCTION LIABILITY SYSTEM IS NOT ENABLED**

## 1. Purpose and boundary

The Player Protection Reserve exists to back finalized, withdrawable AUC obligations to players. Its raw ERC-20 balance is not free liquidity. A liability is created only from an authoritative, finalized source event under a versioned accounting policy; a browser balance, DEMO_AUC record, admin note or client-supplied amount is never sufficient.

This specification defines the complete target accounting model. The current contract implements a narrower per-claim funded amount, aggregate `totalUnpaidLiability`, exact reserve-backing checks, and a one-time claim to the wallet frozen in the claim. It does not yet implement per-player aggregate liability, claim reservation/authorization signer, deposits, production backend reconciliation, or outgoing reallocation.

## 2. One canonical accounting convention

Use one reserve-wide aggregate liability counter, `totalOutstandingLiability`, and one per-player withdrawable liability counter, `playerLiability[player]`.

**Critical convention:** `totalOutstandingLiability` includes every finalized unpaid player liability, including amounts currently reserved by an in-flight claim. A claim reservation is a status/anti-replay lock on a portion of an existing liability; it is NOT a second liability and must NOT be subtracted a second time from reserve solvency.

This avoids the common double-counting error in which the same reserved claim is deducted once as an unpaid liability and again as a pending claim.

For every player:
- `playerLiability[player]` is the amount finalized and not yet paid.
- The sum of all player liabilities must equal `totalOutstandingLiability`.
- A live claim reservation identifies a specific portion of that player's existing liability. It does not increase or decrease either liability counter.
- On successful payment, the exact paid amount is deducted from both player and aggregate liability in the same transaction as the token transfer.
- On cancellation or safe expiry before submission, only the reservation lock is released; the liability remains payable.

All amounts use integer AUC base units (18 decimals). No floating-point arithmetic.

## 3. Solvency and reallocation equation

Define:
- `P`: actual AUC token balance held by Player Protection Reserve.
- `L`: `totalOutstandingLiability`, including reserved/in-flight claims.
- `B`: approved minimum solvency/operational buffer, expressed in AUC base units.
- `R`: aggregate amount reserved by pending outgoing Treasury reallocation requests.
- `E`: eligible surplus.

The only permitted formula is:

```
E = max(0, P - L - B - R)
```

The contract must use checked integer arithmetic and fail closed if any accounting invariant is broken. It must not accept a founder-supplied value for `L`, `B` or `E`.

A pending claim reservation is intentionally NOT another term in this formula because its amount remains included in `L`. The claim reservation still prevents duplicate claims and conflicting state transitions. If a future implementation instead removes reserved claims from `L`, it must add them as a separate protected term; mixing the two conventions is prohibited.

The buffer policy must be explicitly approved, versioned and changed only through a delayed governance process. Until the buffer is defined and the liability ledger is live and independently reviewed, Player Protection's eligible surplus is **zero** and all outgoing reallocation remains disabled.

## 4. Liability creation and funding must be atomic

A new liability may be recorded only when all required funds have arrived in the reserve and the source event is final. The preferred future game-settlement handoff is one atomic on-chain operation:

1. Validate the unique finalized round/settlement ID, player identity reference, pre-bound verified wallet, game version, exact amount and settlement authorization.
2. Confirm the Game Treasury has the exact payable amount available under its own exposure ledger.
3. Move the exact AUC amount from Game Treasury through the approved Vault-mediated path into Player Protection.
4. Increase `playerLiability[player]` and `totalOutstandingLiability` by exactly the same amount.
5. Mark the source settlement ID consumed and emit an auditable liability-created event.

All steps must succeed or revert together. Never create an on-chain liability based only on an off-chain database update or an unconfirmed transfer. A direct segment-to-segment transfer is not permitted under the current token guard; this atomic handoff requires a separately reviewed future Vault/segment interface and is not implemented today.

For a deposit-backed liability, the deposit must first be verified at the required chain finality and credited under a unique deposit reference. The liability amount must reflect the approved accounting formula after fees, reversals and prior claims. The same deposit reference cannot be credited twice.

If the funding transfer succeeds but liability recording fails, the whole transaction must revert. If an off-chain system cannot prove whether a transaction succeeded, it must reconcile the canonical chain receipt before retrying; timeout is not proof of failure.

## 5. Claim reservation, authorization and payment lifecycle

The lifecycle is constrained as follows:

1. **FINALIZED:** authoritative source and amount are final; wallet destination is frozen.
2. **RESERVED:** a unique claim ID and reservation ID lock an exact amount not greater than the player's unreserved liability. The liability counters remain unchanged.
3. **AUTHORIZED:** a dedicated signer authorizes the exact chain, reserve, token, claimant/caller, recipient, amount, claim ID, nonce and expiry. The signature does not itself prove payment.
4. **SUBMITTED:** a transaction is pending. Reservation remains live and the claim cannot be issued again.
5. **PAID:** only after the token transfer succeeds on-chain; the same transaction marks the claim consumed and reduces both liability counters by the paid amount.
6. **CANCELLED / safely EXPIRED / REVOKED:** only before submission, or after a chain-state check proves no successful or pending transaction can still consume the authorization. Release the reservation exactly once; the underlying liability remains.
7. **DISPUTED:** freeze the claim and reservation. No automatic release or reissue until auditable resolution.

The player initiates the ordinary withdrawal from the same verified wallet that receives the AUC. This is the player's own transaction and may require the player's wallet confirmation and native gas in the initial design; it never requires the founder's OKX signature, founder approval or routine admin approval. A later gas-sponsored design may submit the player's exact authorized claim without changing the no-founder-approval rule. A later wallet relink must not redirect an existing liability. A destination change requires a separately authenticated, auditable process before claim authorization; never allow an admin to override the signed recipient.

On payment, perform state updates before the external token call and use a reentrancy guard; if SafeERC20 transfer fails, the entire transaction must revert, restoring the claim and liability state. A successful transfer emits a payment event with claim ID, player reference, recipient and exact amount. Off-chain status becomes paid only after receipt reconciliation under the configured finality policy.

## 6. Underfunding and pause behavior

The reserve is solvent only if:

```
P >= L + B
```

If this condition fails, or any accounting mismatch/stale state is detected:
- reject new liability commitments and new AUC wagers that could create additional player exposure;
- do not create new claims beyond already recorded liabilities;
- do not permit outgoing reallocation;
- preserve all recorded liabilities and their claim records;
- alert operators and enter the defined incident/reconciliation process.

Underfunding must never erase, haircut, reorder or silently rewrite a player's liability. A pause may stop new commitments and suspicious authorizations, but the recovery policy must avoid unnecessarily stranding already valid claims. Re-enabling claims after an incident requires reconciled balances, signer integrity and an auditable recovery decision.

## 7. Reallocation eligibility

Player Protection may expose an eligible surplus view only after its own liability ledger and buffer policy are implemented, tested and independently reviewed. The segment itself—not the Vault owner, UI or backend—must compute eligibility from on-chain state.

- `P` is read from the configured AUC token balance.
- `L` is the aggregate finalized unpaid liability, including reserved claims.
- `B` is the approved buffer.
- `R` is the total of live outgoing reallocation reservations.
- A new reallocation request must reserve its amount immediately so concurrent requests cannot promise the same surplus.
- Cancellation releases only that reservation.
- Execution must re-check solvency and eligibility, then atomically return the amount to the Vault and forward it to the fixed destination.
- Emergency timing (10 minutes) never bypasses the formula, liability coverage, buffer, reservation or pause checks.

Because the current contract has no liability ledger, buffer policy or outbound function, its eligible surplus must remain zero and every outgoing reallocation attempt must fail closed.

## 8. Required identifiers and events

Every source liability and claim must have unique, domain-separated identifiers. At minimum bind:
- chain ID, reserve contract and AUC token contract;
- opaque player account reference and verified wallet;
- source type, source event/reference and policy version;
- exact amount in base units;
- liability ID, claim ID, reservation ID and per-player nonce;
- creation/finalization/authorization/expiry timestamps;
- state/version and transaction hash when submitted.

Emit events for liability creation, claim reservation, authorization/revocation, reservation release, payment, dispute and any future buffer-policy or reallocation change. Events are append-only evidence, not a substitute for checking contract state and receipts.

## 9. Required tests and invariants

### Accounting and funding
- Sum of all player liabilities always equals `totalOutstandingLiability`.
- A source event, deposit reference, round ID or liability ID can create a liability at most once.
- Liability creation and exact reserve funding are atomic.
- No liability can be created if the reserve would become underfunded.
- No floating-point or decimal-string rounding path exists in contract accounting.

### Claims and concurrency
- A player cannot reserve more than their unreserved finalized liability.
- Two simultaneous claims cannot reserve the same amount.
- Two players racing for reserve capacity cannot overcommit aggregate liabilities.
- A claim reservation does not double-subtract liability in the surplus formula.
- Duplicate claim IDs/nonces, wrong caller, wrong recipient, wrong chain, wrong token, wrong reserve, expired or revoked authorization all revert.
- A wallet relink cannot redirect a finalized liability.
- Failed token transfer reverts claim consumption and liability reduction.
- A successful transfer reduces player and aggregate liability exactly once.
- A timeout, dropped or replaced transaction cannot trigger unsafe reservation release or duplicate payment.

### Solvency and reallocation
- Fuzz `P`, `L`, `B` and `R` around zero and boundary values; prove `E = max(0, P-L-B-R)`.
- `E` is zero whenever `P <= L+B+R`.
- A reallocation cannot reduce `P` below `L+B`.
- Concurrent reallocation requests cannot reserve the same surplus twice.
- Cancellation releases one reservation once; execution consumes it once.
- Emergency mode changes only the delay and per-request cap, never eligibility.
- Pause, stale accounting and invariant failures reject new liabilities and reallocation.
- Invariant/fuzz tests prove no double payment, no liability loss, no reserve overcommit and total AUC supply conservation.

## 10. Decisions and implementation gates still open

This specification deliberately does not choose:
- the numerical buffer amount or formula;
- the detailed custody, key-rotation and operational limits for one isolated automatic claim-authorization signer; ordinary player withdrawals must not require founder or routine admin approval;
- the final claim authorization/revocation and signer rotation procedure for automatic player claims, with no founder approval in the ordinary withdrawal path;
- the final 7%/7%, 93%, jackpot carve-out, withdrawal-fee and 24-hour accounting formulas;
- the game randomness/paytable and legal eligibility rules.

Before implementation: settle these policy inputs, design the atomic Game Treasury-to-Player Protection funding interface, implement a canonical liability ledger and claim state machine, add unit/integration/invariant/fuzz tests, review the backend reconciliation process, and obtain independent smart-contract/security review.

## 11. Current implementation status

- `AureonPlayerProtectionReserve.sol` is no longer a locked-balance-only shell: it records Vault-only claims, tracks `totalFunded`, `totalClaimed` and `totalUnpaidLiability`, verifies token backing, and pays the exact amount once to the frozen wallet through `claim(claimId)`.
- `AureonTreasuryVault.fundPlayerSettlement` atomically forwards the frozen finalized payable from Game Treasury, records the funded claim and marks the Controller settlement funded.
- The current claim is a direct player-wallet transaction; no claim signer or relayer is implemented. The agreed 1% withdrawal fee is not applied by this contract.
- The target per-player aggregate liability model, deposit-backed liability flow, reallocation accounting and full production backend reconciliation remain unimplemented.
- Existing Supabase balances and withdrawals remain DEMO_AUC and are not real AUC liabilities.
- The current game controller explicitly remains a foundation boundary, not production wagering infrastructure. No contract has been deployed to Sepolia or Mainnet.

# AUREON Founder Treasury Reallocation Policy

Status: **Founder-approved direction; implementation specification and audit required. No reallocation function is currently deployed or implemented.**

## Purpose

The four AUC financial segments remain separately accounted for in normal operation. The founder must nevertheless have a controlled way to move eligible surplus between segments when a genuine business or operational emergency requires it.

This is not a mint, a change to total supply, or permission to spend protected liabilities.

## Authority and delays

- Only the current founder-controlled Vault owner may create a reallocation request.
- Normal reallocation delay: **48 hours**.
- Emergency reallocation delay: **10 minutes**.
- Emergency maximum: **1,000,000 AUC per request**.
- The emergency limit is per request, not a lifetime limit. Repeated requests remain constrained by eligible source surplus, target limits, and on-chain accounting.
- Every request and execution must emit an on-chain event recording source segment, destination segment, amount, emergency flag, request time, execution time and request identifier.
- A request must be cancellable by the owner until execution. No UI-only approval may bypass the contract delay.
- The exact source, destination, amount, current balances, protected liabilities/earmarks, and resulting balances must be shown before the owner signs.

## Protected funds and non-negotiable restrictions

1. **Player Protection:** confirmed withdrawable player liabilities and their approved solvency buffer are never eligible for reallocation. The current claim/liability accounting is not implemented. Therefore, until an audited on-chain or equivalently enforceable liability ledger exists, **no funds may be reallocated out of Player Protection Reserve at all**. A future implementation may expose only a rigorously verified surplus above liabilities plus the approved buffer; it must fail closed if liability data is stale, unavailable, inconsistent or underfunded.
2. **Jackpot:** funds earmarked for an open campaign, a qualified but unpaid win, or any published prize commitment are never eligible. Until per-campaign earmarks, settlement proof and award state are implemented and audited, **no funds may be reallocated out of Jackpot Treasury**. Only demonstrably uncommitted surplus after campaign closure may be considered in a future reviewed implementation.
3. **Game Treasury:** only funds not reserved for accepted rounds, maximum potential payouts, pending settlement or other operational commitments may be considered. Until exposure accounting is implemented, do not enable outgoing reallocation from Game Treasury.
4. **Company Treasury:** only finalized, unencumbered company funds may be considered. Pending company obligations and already committed expenses are excluded.
5. No reallocation may create an unfunded liability, reduce a protected reserve below its required amount, or make a destination exceed its approved capacity.
6. No direct segment-to-segment transfer is permitted. The future flow must be mediated by the Vault and leave a complete audit trail.

### Accounting model for a safe reallocation

A future implementation must not treat a segment's raw ERC-20 balance as free money. Each source segment must expose an on-chain, fail-closed amount that is genuinely eligible to leave after all protected commitments and already-pending reallocation requests are deducted.

The intended lifecycle is:

1. The founder creates a Vault request naming the exact source segment, destination segment, amount and normal/emergency mode.
2. The Vault validates that the source and destination are different fixed segments, the source has sufficient eligible surplus, the destination has remaining approved capacity, and the source amount is not already reserved by another pending request.
3. The request reserves the source surplus immediately. This prevents two simultaneous requests from promising the same AUC.
4. After the applicable delay, the Vault atomically instructs the source segment to return the reserved AUC to the Vault, then transfers that exact amount to the fixed destination segment.
5. If either transfer or any accounting update fails, the whole transaction reverts. The request cannot be partially completed.
6. Cancellation releases only the request's source reservation and does not move funds.

The Vault must track reallocation separately from its original one-time funding releases. A suggested accounting invariant per segment is:

- net funded amount = original Vault releases + reallocation inflows - reallocation outflows;
- net funded amount + pending incoming commitments must never exceed the approved segment budget;
- pending outgoing reallocation must never exceed the segment's currently eligible surplus;
- the sum of all segment balances plus the Vault balance must remain conserved, excluding only explicitly authorized player/game/jackpot/company outflows already recorded by their own audited ledgers.

The one-time budget itself remains immutable. Reallocation changes the net allocation between segments; it does not mint AUC, enlarge the total budget, or reset a segment's historical release record.

### Eligibility must be computed by each segment, not asserted by the owner

- Player Protection eligibility must equal balance minus confirmed unpaid player liabilities, required buffer, and pending claims/reallocation reservations. In this foundation, claims/liability accounting is absent, so eligibility is zero.
- Jackpot eligibility must equal balance minus all open campaign earmarks, qualified unpaid awards and pending reservations. In this foundation, campaign accounting is absent, so eligibility is zero.
- Game eligibility must equal balance minus accepted-round maximum exposure, pending settlement obligations and operational buffer. In this foundation, exposure accounting is absent, so eligibility is zero.
- Company eligibility must equal balance minus finalized-but-unpaid company obligations and pending reservations. In this foundation, company obligation accounting is absent, so eligibility is zero.
- Consequently, **the current contracts must reject all outgoing segment reallocations**. This is deliberate fail-closed behavior, not a missing owner override. Eligibility may become nonzero only after the relevant segment-specific accounting is implemented, tested and independently reviewed.


The current Vault only releases from the Vault to fixed segment addresses. The segment shells have no outbound transfer function, and the Vault's current one-time budgets cannot be edited. Therefore this policy **does not describe existing functionality**.

A future implementation must:
- Add a narrowly scoped segment-to-Vault return path, callable only by the Vault and only for an amount proven eligible by that segment's own accounting.
- Add a Vault reallocation request that binds source, destination, amount, emergency flag and delay at creation.
- On execution, atomically recover the approved amount from the source segment into the Vault and forward it to the fixed destination segment; if either transfer fails, the entire transaction must revert.
- Update source and destination budget/accounting ledgers atomically, without allowing double counting, budget inflation or reuse of pending commitments.
- Preserve the existing 48-hour normal delay and 10-minute emergency delay, with the 1,000,000 AUC per-request emergency cap.
- Prevent self-transfer, zero amounts, duplicate/finalized requests, stale accounting, reentrancy, and any route involving an ineligible source.
- Include pause behavior, cancellation, events, and invariant/fuzz tests for concurrent requests and interleaved execution.
- Ensure emergency reallocation does not bypass segment-specific restrictions or become a general-purpose owner sweep.

For the unified cross-segment accounting, source/destination capacity rules, conservation invariants, no-double-counting transitions and reconciliation requirements that a future reallocation implementation must satisfy, see [Cross-Segment Financial Accounting Model](./AUC_CROSS_SEGMENT_FINANCIAL_ACCOUNTING_MODEL.md).

## Current implementation boundary

- Existing emergency Vault release remains **Vault -> Game Treasury only**, with a 10-minute delay and 1,000,000 AUC per-request cap.
- Existing normal Vault release remains **Vault -> one fixed segment**, with a 48-hour delay.
- Existing segment contracts remain locked-balance shells with no outbound transfer.
- No cross-segment reallocation is currently available.
- No contract is deployed. This is a source/design decision only, not transaction authorization.

## Acceptance tests required

- Unauthorized callers cannot request, cancel or execute a reallocation.
- Emergency request to any eligible destination uses exactly the 10-minute delay and rejects amounts above 1,000,000 AUC.
- Normal reallocation uses exactly the 48-hour delay.
- Player liabilities and buffer can never be withdrawn or reallocated.
- Jackpot campaign earmarks and unpaid awards can never be withdrawn or reallocated.
- Game round exposure and pending settlement commitments remain protected.
- Company committed obligations remain protected.
- Failed source return or destination funding reverts all state and token movement.
- Pending requests reserve source surplus so parallel requests cannot overbook it.
- Source and destination accounting remain conserved after request, cancellation and execution.
- Fuzz/invariant tests prove total AUC supply remains unchanged and no segment balance is counted twice.

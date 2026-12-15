# AUREON Company Treasury — Obligation Accounting and Withdrawal Eligibility

Status: **DESIGN SPECIFICATION ONLY — NO COMPANY LEDGER, WITHDRAWAL OR OUTGOING REALLOCATION IS IMPLEMENTED**

## 1. Purpose and authority boundary

This specification defines the accounting records and solvency checks required before Company Treasury may pay company expenses, make founder/company withdrawals, or expose any surplus to the founder-controlled Vault reallocation process.

The current `AureonCompanyTreasury.sol` is a locked-balance shell. It has no accounting ledger, withdrawal function or outbound transfer function. Its outgoing reallocation-eligible surplus is therefore **zero**, regardless of its token balance.

Company Treasury is separate from Game Treasury, Player Protection Reserve and Jackpot Treasury. It may spend only its own finalized, unencumbered funds. It may not take player liabilities, jackpot commitments, unsettled game exposure or another segment's budget.

This specification does not finalize the business revenue percentages or authorize any transaction.

## 2. Canonical accounting buckets

All accounting uses integer AUC base units and immutable, uniquely identified records. At minimum, Company Treasury must reconcile:

- `C`: actual AUC token balance held by Company Treasury.
- `F`: finalized company inflows, each tied to a reconciled accounting record and source transaction/period.
- `O`: finalized but unpaid company obligations, including approved invoices, taxes, service costs and other payable commitments.
- `K`: approved but not yet finalized/settled expense commitments that must remain reserved.
- `W`: pending company withdrawal reservations, including timelocked requests not yet executed.
- `R`: pending outgoing reallocation reservations to the Vault.
- `B`: formally approved operating buffer, if adopted.

A future eligibility view must calculate:

`eligibleSurplus = max(0, C - O - K - W - R - B)`

Each amount must occupy exactly one accounting bucket at a time. In particular:
- When an expense commitment becomes a finalized payable, move its amount from `K` to `O` atomically; do not count it in both.
- When an approved withdrawal request is created, reserve the amount in `W`; it must not also be recorded as a second expense obligation in `O`.
- When an expense or withdrawal is paid, reduce its reserved bucket only after the transfer succeeds and the receipt is reconciled.
- When an obligation is cancelled, release only its own reservation after the cancellation is authorized and recorded.
- A pending outgoing reallocation is counted in `R` exactly once and cannot also be reserved by another request.

The formula is a future accounting requirement, not a currently callable feature. Until these buckets are implemented, reconciled and independently reviewed, all Company Treasury outgoing reallocation must fail closed with eligible surplus equal to zero.

## 3. Finalized company inflows

An inflow may be credited to Company Treasury only when its source, amount, calculation version and finality are independently verifiable.

Each inflow record must bind:
- unique accounting record ID and accounting-period ID;
- source category and source segment/contract;
- source transaction hash and chain ID, where on-chain;
- immutable game-ledger batch or reconciliation proof, where derived from gameplay;
- formula/version hash and exact integer inputs;
- gross amount, deductions and final net company allocation;
- timestamp, finality status and reconciliation result.

A database balance, admin edit or UI event alone is not sufficient proof of finalized company revenue. Corrections must be append-only reversal/adjustment records linked to the original record; never silently overwrite historical accounting.

Company Treasury must not count a Vault budget release as earned company revenue. It is a funding movement, not a revenue event. The reporting layer must distinguish initial allocations, finalized operating revenue, expenses, withdrawals and cross-segment reallocation.

## 4. Revenue formula — partial contract implementation

The following contract paths now implement the founder-approved 7% / 93% split using exact integer AUC base units:

- **Finalized losing stake:** 7% of the frozen stake principal is company gross allocation; the remaining 93% stays in Game Treasury as free game liquidity after the principal liability is released.
- **Finalized winning payable:** the adapter's frozen `payableAmount` is treated as the gross winnings amount; 7% is company gross allocation and 93% is funded as the player's claim in Player Protection.
- **Jackpot carve-out:** 1% of each company gross allocation is routed to Jackpot Treasury; the remaining 99% goes to Company Treasury. This is 1% of the 7% company share, not 1% of the gross stake or winnings.
- All transfers are atomic and check exact token balance deltas. Settlement is marked funded against the full gross payable amount, while the player's protected claim is the 93% net amount.

**Not yet implemented:** a distinct player wallet top-up/deposit contract path and its 7% incoming-funds rule. The existing stake-ingress function transfers the full stake into Game Treasury and records it as protected principal; it must not be skimmed at ingress before the round result is finalized. The separate 1% withdrawal fee is also not implemented in the AUC contracts and must remain a distinct accounting category, not Company Treasury revenue or assumed exact gas reimbursement.

The winning rule above explicitly uses the finalized adapter payable as the gross winnings base (not net profit). Loss and win calculations floor the 7% company amount to integer base units; the exact remainder stays with the player/Game Treasury respectively. The jackpot amount is then floored from the company allocation, and the remaining company amount goes to Company Treasury.

Void/refund treatment, bonuses and promotional credits, failed deposits, dust accumulation, corrections and the exact incoming top-up base still require a versioned policy and tests before live use.

## 5. 24-hour accounting periods

The system must use deterministic 24-hour accounting cycles rather than a local-calendar-day interpretation. Each cycle must have a unique period ID, a fixed UTC timestamp boundary and a recorded formula version.

The exact epoch anchor and treatment of late-arriving events, chain reorganizations, delayed settlements and corrections must be fixed before implementation. Do not use a user's local timezone or daylight-saving transitions to calculate a financial period. A period must not be marked FINAL until its accepted game events, deposits, winnings, fees, refunds and on-chain movements are reconciled under the finality policy.

A late event must be recorded as a linked adjustment in the appropriate period or a later correction period according to the published policy; it must never silently rewrite a finalized period. The period close process must be idempotent and replay-safe.

## 6. Company expense and withdrawal workflow

Before any outgoing payment feature is enabled, it must distinguish company expense payments from founder/company withdrawals.

Every request must bind:
- unique request ID, request type and reason;
- exact AUC amount in base units;
- fixed destination address and destination classification;
- chain ID, token address and Company Treasury address;
- accounting-period and supporting obligation IDs, where applicable;
- current balance, all protected buckets, buffer and projected post-payment balance;
- request time, delay, expiry, cancellation state and execution state.

The workflow must:
1. validate that the request is within the Company's own eligible balance and any separately approved policy limit;
2. reserve the amount immediately so concurrent requests cannot overbook the same funds;
3. require an explicit founder-controlled owner action from the connected OKX wallet;
4. apply the approved timelock and allow owner cancellation before execution;
5. display the exact token, chain, contract method, amount, destination, reason, current/protected/projected balances and estimated network fee before signing;
6. execute only to the destination fixed in the request;
7. mark payment complete only after successful on-chain receipt, finality and balance reconciliation.

A UI click or backend status is not an on-chain signature. No backend, browser or admin panel may request or store the founder's private key, seed phrase or recovery phrase. Do not silently add a second wallet or multisig requirement; the current founder direction uses one OKX wallet, while key-loss/compromise risks remain an explicit launch gate.

The exact company withdrawal delay and any per-request limits must be approved before coding. Do not assume the Vault's 48-hour/10-minute release timings automatically govern company withdrawals; these are separate workflows. Emergency reallocation is not an emergency company withdrawal and must not bypass company obligations.

## 7. Reallocation policy

Company Treasury may be a source for future cross-segment reallocation only when the segment's own on-chain or equivalently enforceable accounting proves the amount is unencumbered.

Eligible source surplus must deduct:
- finalized unpaid company obligations (`O`);
- approved expense commitments (`K`);
- pending company withdrawal reservations (`W`);
- pending outgoing reallocation reservations (`R`);
- approved operating buffer (`B`).

The owner cannot assert surplus manually or override stale/missing accounting. If any bucket cannot be read, reconciled or independently validated, eligibility is zero.

Any future reallocation still uses the founder-approved Vault-mediated flow: normal delay 48 hours, emergency delay 10 minutes, emergency maximum 1,000,000 AUC per request. The emergency limit is per request, not a lifetime cap, but repeated requests remain constrained by actual eligible surplus and destination capacity. No direct segment-to-segment transfer is permitted; source return to Vault and exact onward funding must be atomic.

Emergency reallocation cannot bypass company payables, approved commitments, pending reservations, buffer, pause state or destination budget. It is not a general owner sweep.

## 8. Reporting and audit trail

The admin/reporting interface must provide:
- opening/closing on-chain balance per period;
- finalized inflows by source, formula version and transaction hash;
- full calculation inputs and reconciliation outcome;
- outstanding obligations and expense commitments by status;
- pending, cancelled and executed company withdrawals;
- pending, cancelled and executed reallocation requests;
- destination, amount, fees, transaction hashes and receipt/finality status;
- append-only adjustments, disputes, incident notes and reviewer identity.

Reports must distinguish AUC from DEMO_AUC virtual balances. A Sepolia token balance is not proof of revenue, market value, redemption capacity or real-world solvency.

## 9. Required tests before implementation

Unit, integration, invariant and fuzz tests must prove:

- no inflow is finalized twice or without an authorized source and reconciliation proof;
- a Vault allocation is not misreported as earned revenue;
- period close is deterministic, idempotent and handles late events/reorgs under the approved policy;
- percentage calculation, rounding and corrections match the approved immutable formula version;
- moving a commitment from `K` to `O` does not double-count or release funds;
- concurrent expenses, withdrawals and reallocation requests cannot reserve the same AUC twice;
- total reservations never exceed actual balance after buffer and existing commitments;
- payment failure rolls back state; a timeout or dropped transaction does not release a reservation prematurely;
- wrong chain, token, treasury, recipient or request ID reverts;
- owner-only request/cancel controls and exact delay/limits are enforced;
- no company request can draw from another segment;
- emergency reallocation cannot bypass any obligation, buffer, pause or capacity check;
- balances, ledger buckets, events and receipts reconcile after every transition.

## 10. Explicit open decisions

Before implementation, formally approve:
1. the exact definition and on-chain path for incoming wallet top-ups, including when their 7% company allocation is recognized and how it reconciles with the already implemented 7% finalized losing-stake and 7% gross finalized-winning-payable paths;
2. the final event taxonomy and calculation order for the 93% player pool and 1%-of-company jackpot carve-out across deposits/top-ups, accepted/settled stakes and winnings; finalized win and loss settlement paths are implemented, but the separate top-up path is not;
3. the separate 1% withdrawal-fee basis and accounting destination;
4. the 24-hour epoch anchor, late-event and correction policy;
5. company operating buffer methodology and target;
6. permitted expense categories, supporting evidence and approval roles;
7. company withdrawal delay, limits and recipient policy;
8. accounting authority, signer/custody design, key rotation and incident recovery.

**Current state:** Company Treasury has no accounting ledger, withdrawal function or outbound reallocation path. No company payment is enabled. Eligible surplus remains zero until implementation, testing and independent review are complete.

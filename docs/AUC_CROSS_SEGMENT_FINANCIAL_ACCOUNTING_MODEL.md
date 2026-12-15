# AUREON Cross-Segment Financial Accounting Model

Status: **INTEGRATED DESIGN SPECIFICATION ONLY — NOT IMPLEMENTED, NOT DEPLOYED, NOT AUDITED**

## 1. Purpose and authority

This document joins the four segment-specific accounting specifications into one system-wide model. It is the shared reference for balances, obligations, reservations, transfers, reconciliation, emergency controls and audit evidence.

It does not authorize AUC wagers, player claims, jackpot awards, company withdrawals, segment outflows, cross-segment reallocation or deployment. The current four segment contracts remain locked-balance shells. Until the relevant ledgers and controls are implemented and independently reviewed, every segment's eligible outgoing surplus is **zero**.

If a segment-specific specification and this document appear inconsistent, do not silently choose one. Stop the affected flow, record the discrepancy, and reconcile the documents before implementation. Segment-specific liability definitions remain authoritative for their own domain; this document defines the common cross-segment envelope and conservation rules.

## 2. Fixed-supply and custody model

AUREON has a fixed maximum and initial supply of 100,000,000 AUC (18 decimals), minted once:
- 100,000 AUC to the founder's personal wallet.
- 99,900,000 AUC to the Treasury Vault.

There is no future mint path. The token source has no owner, mint, tax, pause or upgrade function. This accounting model must never assume that the Vault or a segment can create AUC.

Track the actual ERC-20 balances separately for:
- founder/personal and other external wallets;
- Treasury Vault;
- Game Treasury;
- Player Protection Reserve;
- Jackpot Treasury;
- Company Treasury;
- any future approved escrow or custody contract.

Native ETH for gas is a separate asset and ledger. It is not AUC, not a fifth AUC segment and must never be included in AUC balance or solvency calculations.

### Supply conservation

At any reconciled block, the sum of all AUC balances across all addresses equals the fixed total supply. For the controlled Treasury subsystem, use:

`VaultBalance + GameBalance + ProtectionBalance + JackpotBalance + CompanyBalance`

and explicitly account for every AUC transfer crossing that subsystem boundary. Do not claim that the five-balance subtotal is constant after player claims, company withdrawals, jackpot awards, founder transfers or other legitimate external outflows.

Internal Vault/segment funding and future segment reallocation are net-zero within the controlled subsystem. External transfers reduce the controlled subtotal and increase the recipient/external-wallet balance by the same amount. No unexplained difference is accepted as rounding, fees or "dust": ERC-20 transfer amounts are exact integer base units. Any transfer fee would require a different token design and is not part of the current fixed-supply token.

Reconciliation must compare:
1. canonical token balances at a specified chain ID and block;
2. contract storage accounting buckets at that same chain state;
3. finalized transaction receipts and emitted events;
4. the off-chain event ledger's projection of those confirmed facts.

A balance is not proof of free liquidity. A contract's internal counter is not proof that tokens arrived. Both must reconcile.

## 3. Three distinct records — never confuse them

### A. On-chain source of truth

The ERC-20 token balance at a canonical block is the source of truth for custody. Segment contract storage is the source of truth for on-chain liabilities, earmarks, reservations, budgets, request states and role configuration once those features are implemented.

### B. Append-only off-chain financial event ledger

The backend maintains an append-only projection for reporting, operational review and reconciliation. It may not override contract state, fabricate funds, change game outcomes, or authorize a payment unsupported by on-chain state and the relevant approved proof.

Corrections use linked compensating events; never edit or delete historical financial events to make a report balance.

### C. Chain transaction receipts and finality

A transaction hash is not by itself proof of success or finality. Store receipt status, block number/hash, confirmations/finality status and any reorg/replacement history. Mark a financial action complete only under the configured chain finality policy. A timeout or RPC error is not proof that a transaction failed; reconcile canonical chain state before retrying.

## 4. Shared financial event schema

Every material financial action must have a unique event identity and an idempotency key. Suggested canonical fields:

| Field | Meaning |
|---|---|
| `eventId` | Globally unique immutable event identifier |
| `idempotencyKey` | Domain-separated key preventing duplicate processing |
| `eventType` | Deposit, stake accepted, round opened/finalized, liability created, claim reserved/paid, campaign funded/awarded/paid, company inflow/expense/withdrawal, Vault release, reallocation, pause/resume, reconciliation adjustment |
| `status` | Proposed, reserved, submitted, confirmed, finalized, cancelled, failed, disputed, reversed-by-compensation |
| `chainId` | Exact EVM chain ID |
| `tokenAddress` | Exact AUC contract address |
| `sourceAddress` / `destinationAddress` | Exact custody endpoints where applicable |
| `sourceSegment` / `destinationSegment` | Fixed enum values; null only for non-segment endpoints |
| `amountBaseUnits` | Exact unsigned integer string; never floating point |
| `domainReference` | Related round, claim, campaign, company period, deposit or request ID |
| `policyVersion` / `formulaVersion` | Version of the rules used to calculate or authorize the event |
| `createdAt` / `updatedAt` | UTC timestamps |
| `blockNumber` / `blockHash` | Canonical receipt location when on-chain |
| `transactionHash` / `logIndex` | Receipt and exact event-log reference |
| `finalityState` | Pending, confirmed, finalized, reorged or disputed |
| `evidenceHash` | Hash of immutable evidence bundle or proof reference |
| `actor` / `authorizationRef` | Initiator and approval/authorization record, without secrets |
| `correlationId` | Links multi-step operations without merging their distinct state |

Use domain-separated IDs, for example round IDs must not collide with claim IDs or reallocation IDs. Database uniqueness constraints must enforce idempotency keys. Replaying the same event returns the prior result and never changes a bucket twice.

Never store private keys, seed phrases, wallet passwords, OTPs or raw signing secrets in the event ledger, logs or evidence bundle.

## 5. Canonical segment buckets and eligibility

All amounts are integer AUC base units. The segment itself must compute its own eligible surplus from on-chain state. The Vault, backend, UI and owner may not supply an asserted surplus number.

### 5.1 Game Treasury

Define:
- `G`: actual Game Treasury AUC balance.
- `R`: maximum exposure reserved for all accepted, non-terminal rounds.
- `O`: finalized unpaid Game Treasury obligations not yet discharged or atomically handed to Player Protection.
- `B_G`: approved operational buffer.
- `P_G`: live outgoing reallocation reservations.

`eligibleGameSurplus = max(0, G - R - O - B_G - P_G)`

A new round may be accepted only if liquid funds after existing reservations and obligations cover its immutable worst-case exposure. A round win converts its payable amount from exposure into an obligation; a loss releases exposure only after final proof/finality. The exact payable amount must be atomically funded and recorded as a Player Protection liability before the Game obligation is removed.

Stake principal must not be labelled free reserve liquidity. Its custody, refund and settlement treatment must be explicitly modelled before AUC wagers are enabled.

### 5.2 Player Protection Reserve

Define:
- `P`: actual Player Protection AUC balance.
- `L`: total outstanding finalized unpaid player liabilities, including reserved and in-flight claims.
- `B_P`: approved minimum protection buffer.
- `R_P`: live outgoing reallocation reservations.

`eligibleProtectionSurplus = max(0, P - L - B_P - R_P)`

**No double counting:** a claim reservation is a lock on part of `L`; it is not a second liability and must not be subtracted again. A successful payment reduces the player's liability and aggregate `L` in the same transaction as the exact token transfer. Until the liability ledger and buffer are implemented and reviewed, eligible surplus is zero and no outgoing transfer/reallocation is permitted.

### 5.3 Jackpot Treasury

Maintain campaign-level buckets:
- `E_i`: immutable funded earmark for campaign i.
- `U_i`: remaining uncommitted campaign capacity.
- `Q_i`: approved unpaid awards, including in-flight award claims.
- `D_i`: paid/finalized awards.

Per campaign, `U_i + Q_i + D_i <= E_i`. The award transition moves value from `U_i` to `Q_i`; it does not create a second commitment or increase the campaign's total earmark. Payment reduces `Q_i` and increases `D_i`.

At aggregate level define:
- `J`: actual Jackpot Treasury AUC balance.
- `U`: total remaining earmarks for open campaigns.
- `Q`: qualified/approved unpaid awards, including in-flight payments.
- `R_J`: pending outgoing reallocation reservations.
- `B_J`: approved jackpot operating buffer.

`eligibleJackpotSurplus = max(0, J - U - Q - R_J - B_J)`

No separate jackpot draw is introduced by this accounting model. Campaign rules, odds, caps, funding and evidence must be fixed before activation. Admin review verifies evidence and rule compliance; it cannot choose a winner, alter randomness or redirect an award. Until campaign accounting and proof verification exist, eligible surplus is zero.

### 5.4 Company Treasury

Define:
- `C`: actual Company Treasury AUC balance.
- `O_C`: finalized unpaid company obligations.
- `K`: approved expense commitments not yet settled.
- `W`: pending company withdrawal reservations.
- `R_C`: pending outgoing reallocation reservations.
- `B_C`: approved operating buffer.

`eligibleCompanySurplus = max(0, C - O_C - K - W - R_C - B_C)`

When an approved expense commitment becomes a finalized payable obligation, move it from `K` to `O_C` atomically; do not count it in both. A withdrawal reservation is separately protected until paid or safely cancelled. The 7%/7%/93% economics, 1% jackpot carve-out and separate 1% withdrawal fee must not be hardcoded until their bases, ordering, refund handling and rounding are approved. Company 24-hour periods must use deterministic UTC boundaries; the exact epoch anchor remains open.

### Current-state rule

All four segment accounting ledgers described above are design specifications, not deployed code. Therefore the present value of each segment's eligible outgoing surplus is **zero**, regardless of its raw token balance. No owner override or emergency mode can change that.

## 6. Cross-segment handoff and reallocation

### Normal funding

The current Vault has a one-time budget per fixed segment and releases only Vault -> segment. Original budgets are immutable. Unallocated Vault balance remains in the Vault. Existing release behavior is not the same as cross-segment reallocation.

### Future reallocation

The founder-approved direction is:
- only the founder-controlled Vault owner may create/cancel a request;
- normal delay 48 hours;
- emergency delay exactly 10 minutes;
- emergency cap 1,000,000 AUC per request, not lifetime;
- no direct segment-to-segment transfer;
- source and destination must be different fixed segments;
- the source must prove eligible surplus from its own live ledger;
- destination must have remaining approved capacity;
- source amount is reserved at request creation;
- owner may cancel before execution; cancellation releases the reservation exactly once;
- execution performs source segment -> Vault -> destination atomically; if either leg or accounting update fails, the entire transaction reverts;
- request and execution events include request ID, source, destination, exact amount, emergency flag, creation/execution times and formula version.

The 10-minute emergency delay changes timing only. It does not bypass liabilities, exposure, earmarks, buffers, destination capacity, reservations, pause controls or reconciliation requirements.

### Budget and reservation invariants

For each segment, track:

`netFunded = originalVaultReleases + reallocationInflows - reallocationOutflows`

The original one-time budget is immutable. Reallocation changes net allocation; it does not increase total AUC or enlarge any segment's approved budget.

- `netFunded + pendingIncomingCommitments <= approvedBudget`.
- `pendingOutgoingReservations <= currently verified eligibleSurplus`.
- The same source funds cannot back two live requests.
- Pending incoming capacity cannot be promised to multiple requests.
- Request cancellation releases only its own reservations.
- Execution updates both segments and the Vault atomically.
- No reallocation may cause an underfunded liability, reduce a protected buffer below its approved minimum, or create an unfunded destination commitment.

Because current segment contracts have no outbound path or eligibility accounting, **all cross-segment reallocation remains disabled**.

## 7. Global no-double-counting rules

The following bucket transitions are canonical:

1. Game round open: reserve maximum exposure once in `R`.
2. Game round finalized with a win: convert the payable portion of `R` to Game `O`; release only unused exposure.
3. Game -> Player Protection handoff: exact token movement and creation of `L` occur atomically; remove the matching Game `O` in that same transaction.
4. Player claim reserved: lock an amount within `L`; do not add another liability bucket.
5. Player claim paid: transfer exact AUC and reduce `L` once; no off-chain "paid" flag before receipt/finality.
6. Jackpot award approved: move amount from campaign `U` to `Q`; do not increase aggregate committed funds.
7. Jackpot award paid: reduce `Q`, increase `D` and transfer exact AUC once.
8. Company expense approved: add to `K`; when it becomes a finalized payable, move `K` to `O_C`, not both.
9. Company withdrawal proposed: reserve in `W`; successful payment clears `W` and records the external outflow atomically.
10. Reallocation requested: reserve source surplus and destination capacity once. It is not yet a token transfer.
11. Reallocation executed: source balance falls, Vault balance temporarily rises within the same transaction, destination balance rises by the exact same amount; internal net total is zero.
12. Cancellation: release only the exact request reservation; no balance changes.

Any retry, duplicate callback, delayed receipt, reorg or uncertain transaction must reconcile canonical state before a new attempt. Never infer failure from timeout and never issue a second payment while the first may still be pending.

## 8. 24-hour accounting periods and reconciliation

The Company and ecosystem reporting cycle is 24 hours, not a local-calendar-day assumption. Use UTC timestamps and fixed 86,400-second intervals anchored to a single explicitly approved epoch. The anchor is unresolved and must be selected before code. Daylight-saving changes and local time zones must not change period boundaries.

Each period must close with:
- opening balances per custody address;
- all finalized inflows/outflows and internal transfers;
- opening and closing liabilities, exposures, earmarks, buffers and reservations;
- pending transactions explicitly carried forward;
- reconciliation differences (which must be zero or block closure);
- formula/policy versions;
- a signed or otherwise authenticated close record and evidence hash.

A period close is a report/reconciliation boundary, not permission to release funds or erase open obligations. Late-arriving finalized events must be linked to their true chain block and handled by an auditable adjustment in the appropriate period.

## 9. Pause, incident and emergency behavior

Pause domains remain separate and observable:
- new game activity;
- game settlement;
- player claim authorization/execution;
- jackpot campaign activation/award approval;
- Vault releases/reallocation;
- company withdrawals;
- backend signing.

A Vault pause alone does not mean the whole system is paused. Every pause/resume event records scope, actor, authorization, UTC time, reason code, incident ID, affected requests/rounds/claims/campaigns and required recovery checks.

On an invariant failure, stale or unavailable ledger, unexpected token movement, balance mismatch, signer compromise, reorg or proof failure:
- stop new wagers before accepting player funds;
- stop affected new commitments, releases, reallocation and withdrawal proposals;
- preserve all finalized liabilities, open-round exposure, campaign earmarks, claim/request reservations and submitted transactions;
- retain read-only history and reconciliation;
- do not automatically move funds between segments;
- do not mark a payment paid until its transfer receipt and required finality are verified.

A genuine security incident may justify pausing already-authorized claim execution, but it must never erase, redirect, haircut or silently reorder a valid player liability. The incident record must state why, what scope is paused, who reviews it and what evidence is required to resume. Safe claims should not be indiscriminately blocked merely because an unrelated domain is paused.

Emergency reallocation still obeys every solvency and eligibility rule. It is not a substitute for pausing the affected operation.

Resume only after root cause is documented, credentials are revoked/rotated where needed, addresses/roles/configuration and balances are independently checked, open items are reconciled, invariants pass, regression tests pass and the authorized decision is recorded. If safety cannot be demonstrated, keep the affected domain paused.

## 10. Roles and separation of duties

- **Founder-controlled Vault owner:** may create/cancel only the explicitly supported Vault requests; cannot assert surplus, bypass a delay or rewrite protected segment ledgers.
- **Segment accounting logic:** computes its own liabilities, commitments, buffers and eligible surplus. It must fail closed on inconsistent state.
- **Game settlement authority:** may attest only to a uniquely identified, finalized result under the approved game version; cannot alter a player's verified recipient.
- **Randomness/proof provider:** supplies verifiable evidence; its trust and fallback model require independent review.
- **Jackpot reviewer/admin:** checks published rules and evidence; cannot select winners or change odds/results.
- **Player claim signer:** authorizes only exact reconciled claims, with domain-separated nonce, expiry, chain, token, reserve, player and recipient binding; key is separate from Supabase service-role and user wallet keys.
- **Backend and UI:** submit requests and present state; neither is a source of truth for custody or a substitute for contract checks.
- **Independent reviewer/auditor:** reviews code, accounting invariants, role boundaries and incident recovery before any real-value use.

No one role should be able to create a liability, approve its evidence, redirect its recipient and mark it paid without independent controls and an immutable audit trail.

## 11. Reconciliation procedure

At a fixed canonical block:
1. Read AUC total supply and all known custody balances.
2. Read Vault budgets, released amounts, pending reservations and request states.
3. Read each segment's balance and all implemented liability/commitment/reservation counters.
4. Fetch canonical receipts/logs from the last reconciled block through the selected block.
5. Rebuild the append-only off-chain projection from finalized events and compare each counter.
6. Verify every cross-boundary transfer has exactly one matching source debit and destination credit (or external outflow).
7. Verify no pending transaction is incorrectly treated as final and no finalized transaction is omitted.
8. Verify per-segment solvency formulas and global supply conservation.
9. If any difference remains, mark the affected ledger disputed, freeze risky new activity and do not permit outgoing reallocation.
10. Store the block number/hash, software/formula versions, event range, evidence hash, differences and reviewer decision.

A database repair is never a substitute for correcting the underlying on-chain state. Any necessary correction must be a separately authorized compensating transaction or event and must preserve the original record.

## 12. Required tests before implementation can be enabled

### Unit and integration
- Every segment's eligibility formula at zero, exact boundary, one base unit below and one base unit above.
- Player Protection reserved claims are included in `L` exactly once.
- Jackpot award transition moves `U` to `Q` without increasing total campaign commitment.
- Company commitment transition moves `K` to `O_C` without double counting.
- Game exposure converts to finalized obligation and then to Player Protection liability atomically.
- A failed transfer or failed destination accounting call reverts every related state change.
- Repeated callbacks, duplicated IDs and idempotency-key collisions cannot create a second liability or payout.
- Reallocation request reservations prevent concurrent overbooking; cancellation releases exactly once.
- Normal and emergency delays are exact; emergency cap is per request and does not bypass any eligibility check.
- Destination capacity and immutable budgets are enforced.
- Direct segment-to-segment transfer and unauthorized segment outflow are rejected.
- Pauses are domain-specific; a Vault pause is not misreported as a global pause.
- A claim pause preserves liabilities and pending transaction evidence.
- Reorg, RPC timeout, replaced transaction and failed receipt cases reconcile without duplicate payment.

### Invariants and fuzzing
- Total AUC supply always equals 100,000,000 AUC.
- All tracked AUC balances reconcile to the ERC-20 balance at the same canonical block.
- Each internal transfer is net-zero across Vault plus segments.
- External outflows have an exact recipient, event, receipt and domain obligation reduction.
- No liability, exposure, earmark, expense or reservation is counted twice or silently disappears.
- Segment eligible surplus never exceeds the actual balance less protected buckets.
- Pending outgoing reservations never exceed eligible surplus.
- Pending incoming commitments never exceed destination capacity.
- `netFunded` never exceeds the immutable segment budget.
- No request, round, claim, campaign award or payment can execute twice.
- Any failed invariant forces affected risky operations to fail closed.

## 13. Decisions still required before code

Do not invent or hardcode these:
1. Exact one-time budget for each segment.
2. Exact bases/order/rounding for the 7% incoming and 7% winnings company allocation, 93% player distribution and 1% jackpot carve-out.
3. Exact separate 1% withdrawal-fee basis and destination; it is not assumed to equal network gas.
4. Player Protection funding target and stress-tested buffer.
5. Game operational buffer and approved maximum payout/exposure model.
6. Jackpot campaign buffer, four-tier prize amounts/odds and exact eligibility rules.
7. Company operating buffer, expense approval policy and withdrawal limits/delays.
8. UTC 24-hour accounting epoch anchor.
9. Game stake custody/refund model and authoritative randomness/finality protocol.
10. Claim signer custody, rotation, revocation and recovery policy.
11. Pause authority for each domain and independent resume approver.
12. Destination-capacity policy and whether any future budget increase requires a new governance process. The existing one-time budgets must not be silently edited.
13. Independent review scope for contracts, game math, economics, backend, key custody and operational controls.

## 14. Current implementation status

Implemented source foundations only:
- fixed-supply AUC token and direct-to-segment transfer guard;
- Vault -> fixed segment delayed funding with one-time budgets and Vault-level pending reservations;
- four fixed segment shells and reciprocal token/Vault wiring;
- Vault-local pause;
- read-only Sepolia verifier and isolated OKX connection-only console.

Not implemented:
- Game round exposure and settlement ledger;
- Player Protection liability ledger, claim authorization or payout;
- Jackpot campaign earmark, proof verification or award payout;
- Company inflow/expense/withdrawal ledger;
- cross-segment reallocation and segment outbound functions;
- global pause orchestration;
- production financial event ledger/reconciliation service.

The current verified CI results apply to the previously tested source commit only. This document and its links are documentation changes; they do not alter contract code or establish new test results. Nothing is deployed to Sepolia or Mainnet, and no independent security audit has been completed.

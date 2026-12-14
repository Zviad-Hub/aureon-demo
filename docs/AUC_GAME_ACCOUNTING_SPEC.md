# AUREON Game Accounting — Formula Boundaries and Reconciliation Specification

Status: **WORKING DESIGN — PERCENTAGES ARE NOT IMPLEMENTED; FINAL ECONOMIC BASES REQUIRE FOUNDER APPROVAL**

## 1. Objective

Define a single auditable accounting model before any real AUC fee, player payout, jackpot contribution or company allocation is implemented. The game must never calculate the same economic event differently in the browser, backend, reporting layer and smart contracts.

This specification is for design and test planning. It does not change the existing DEMO_AUC game accounting and does not authorize real-value play.

## 2. Separate asset namespaces

The system must maintain distinct ledgers and types for:
- `DEMO_AUC`: existing off-chain, non-redeemable demo/play balance;
- `AUC`: the future ERC-20 token on the explicitly selected chain and token contract;
- native network gas asset: Sepolia ETH on testnet or the relevant native asset on a future network.

A balance or event in one namespace must never be silently converted into another. Testnet AUC must not be represented as cash, revenue, a guaranteed redemption claim or proof of market liquidity.

## 3. Canonical event lifecycle

Every economic event must have a unique immutable event ID and a stable round/deposit/withdrawal reference. The minimum lifecycle is:

1. **Proposed** — a client or service requests an action; no accounting entry is final.
2. **Accepted / reserved** — eligibility and available-liquidity checks pass; funds or exposure are reserved exactly once.
3. **Finalized** — the authoritative settlement condition is met; immutable ledger entries are written.
4. **Reversed / corrected** — only through a linked compensating event; never silently edit or delete a finalized event.

Retries must be idempotent. A repeated request with the same unique ID must return the original result and must not create a second debit, credit, fee or allocation.

## 4. Event categories and required fields

Each finalized event should record:
- event ID, event type, schema version and timestamp;
- accounting period ID and UTC period boundary;
- player ID and verified wallet reference where relevant;
- game, paytable and rules version where relevant;
- gross amount, token/asset identifier and smallest-unit integer amount;
- all calculated components as separate integer amounts;
- calculation formula/version identifier;
- source and destination ledger accounts;
- round/deposit/withdrawal ID and idempotency key;
- status, reason code and links to any compensating event;
- on-chain transaction hash and receipt status when an on-chain movement exists.

Never use floating-point arithmetic for token amounts. Store integer base units and define rounding direction for every division.

## 5. Distinguish the economic bases

The previously discussed 7% values must not be treated as one ambiguous “7% fee.” The approved direction was to charge a 7% company share in relation to incoming stakes/deposits and a 7% company share in relation to winnings, with a 93% player allocation also discussed. Before coding, the founder must approve the precise base and order for each item.

The specification must separately define:

### A. Incoming funds / accepted stake
Choose and document whether the 7% base is:
- gross deposit received;
- net deposit after a separately defined payment/network charge;
- accepted stake for a game round;
- another precisely defined amount.

A deposit and a wager are not the same event. A deposited balance may be wagered more than once; charging the same “incoming” percentage on both deposit and every stake would create materially different economics. Do not conflate them.

### B. Winnings
Choose and document whether the 7% base is:
- gross prize amount before any deduction;
- net winnings (payout minus the stake);
- a defined prize component only;
- another precisely defined amount.

Also define whether the player-facing paytable displays gross or net payout, whether the stake is returned as part of a payout, and how losing, winning, tie, bonus and void rounds are handled.

### C. Player allocation
Define exactly what “93% player allocation” means:
- a share of a specific gross pool;
- the portion remaining after a fee;
- a paytable return target / RTP concept;
- or another explicitly named measure.

Do not call an allocation a guaranteed return or guaranteed payout. It must not be confused with a certified RTP, which requires independently verified game math and testing.

### D. Jackpot contribution
The discussed “1% of the company 7%” needs an explicit denominator and timing. Confirm whether it is one percentage point of the company share, 1% of the amount collected as company share, or a separate 1% of another base. These are not equivalent. Jackpot contribution must be recorded as a distinct transfer/allocation and must be fully funded before a prize is advertised.

### E. Withdrawal fee
The separately discussed 1% withdrawal fee must specify:
- whether the base is the requested gross withdrawal amount;
- whether the fee is deducted from the request or added on top;
- whether a minimum/maximum applies;
- the recipient and accounting treatment;
- handling of failed, cancelled and partially completed withdrawals.

It must be a separate fee category, not silently deducted from the company 7% share and not represented as the exact network gas cost unless the fee mechanism actually tracks and settles gas that way.

## 6. 24-hour accounting periods

The agreed operating concept is a continuous 24-hour accounting cycle, not a local-midnight reset. For deterministic reconciliation, the proposed technical convention is fixed UTC windows of 86,400 seconds anchored to a documented Unix timestamp.

Before implementation, publish:
- the anchor timestamp and period numbering rule;
- whether events are assigned by acceptance time or finalization time;
- treatment of rounds accepted in one period and finalized in the next;
- late chain confirmations, reorgs, delayed deposits and corrections;
- close procedure and the exact conditions for a period to be marked reconciled.

Do not reset balances at period boundaries. Periods group reports and allocations; they do not erase liabilities or carry-forward balances.

## 7. Required reconciliation equations

For every asset and period, the accounting service must produce a traceable reconciliation:

- opening balance
- plus finalized inflows
- plus finalized player/game credits
- minus finalized payouts and withdrawals
- minus separately recorded fees and allocations
- plus/minus linked correction events
- equals closing ledger balance

The closing ledger balance must reconcile against the corresponding on-chain token balance, with pending transfers, reserved amounts and confirmed player liabilities shown separately. Unexplained differences block new real-value wagers and allocation finalization.

For each protected reserve:
- available balance = confirmed token balance minus outstanding confirmed liabilities and approved buffer;
- new wagers are blocked if any required coverage or maximum-exposure test fails.

## 8. Formula approval record

Before coding percentages, create a versioned approval record containing:
- exact formula and definitions for every base;
- calculation order and rounding;
- numerical examples for deposit, winning round, losing round, void round and withdrawal;
- accounting-period boundary and cross-period examples;
- jackpot funding rule;
- refund/correction policy;
- founder approval timestamp and document version.

A formula change must be versioned and prospective. Do not silently recalculate completed rounds under a newer formula.

## 9. Test plan before implementation

Tests must cover:
- repeated deposits, bets, settlements and withdrawals with duplicate idempotency keys;
- deposit-versus-stake fee distinction;
- winning, losing, tie, bonus and void rounds;
- cross-period accepted/finalized events;
- integer rounding and dust;
- refunds and compensating events;
- withdrawal cancellation, failure and retry;
- jackpot earmark and prefunding;
- reserve liabilities, concurrent claims and maximum game exposure;
- reconciliation mismatch and automatic wager pause;
- isolation between DEMO_AUC, AUC and native gas balances.

Property/invariant tests should prove that finalized allocations never exceed their defined source amount, no segment borrows from another, no player liability is counted twice, and every finalized event is traceable to a unique source event.

## 10. Current implementation boundary

No 7%, 93%, jackpot percentage or withdrawal fee is encoded by this document. The existing game remains DEMO_AUC. The AUC segment contracts remain locked-balance shells. The formula is not approved for production until the founder explicitly confirms the bases, order and examples and the independent legal/security reviews are completed.

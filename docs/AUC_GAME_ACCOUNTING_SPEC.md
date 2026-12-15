# AUREON Game Accounting — Formula Boundaries and Reconciliation Specification

Status: **FOUNDER-APPROVED LOSS ALLOCATION RULE IMPLEMENTED IN THE SEPOLIA PREPARATION BRANCH; OTHER FEE BASES REMAIN UNAPPROVED**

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

The founder-approved rule in this version applies only to an individually finalized losing game round: 7% of that round's accepted stake is allocated to the fixed Company Treasury segment and the remaining 93% stays in Game Treasury as operating/player-payout liquidity. This is not a 93% RTP or a promise that 93% of wagers will be returned to players. It does not authorize a 7% deduction from deposits, winning-round payouts, or player withdrawals. Those bases remain unapproved and must not be inferred from this rule.

The specification must separately define:

### A. Incoming funds / accepted stake
For deposits and accepted stakes outside a finalized losing round, no 7% company allocation is currently approved. The losing-round rule uses the frozen gross stake recorded for that round, not a separate deposit amount. For any future deposit/stake charge, choose and document whether the base is:
- gross deposit received;
- net deposit after a separately defined payment/network charge;
- accepted stake for a game round;
- another precisely defined amount.

A deposit and a wager are not the same event. A deposited balance may be wagered more than once; charging the same “incoming” percentage on both deposit and every stake would create materially different economics. Do not conflate them.

### B. Winnings
For winning rounds, no additional 7% deduction is currently approved. Any future winnings rule must define whether its base is:
- gross prize amount before any deduction;
- net winnings (payout minus the stake);
- a defined prize component only;
- another precisely defined amount.

Also define whether the player-facing paytable displays gross or net payout, whether the stake is returned as part of a payout, and how losing, winning, tie, bonus and void rounds are handled.

### C. Player allocation
For losing rounds, 93% means the exact remainder of the gross stake after the company allocation; it remains in Game Treasury liquidity. It is not a guaranteed player credit, payout rate, or RTP. For any other context, define exactly what “93% player allocation” means:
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

Implemented in the AUC contract branch: after the Controller records a zero-payable `LOSS_FINALIZED` result, anyone may trigger the shared Vault route. Game Treasury verifies the frozen player/stake terms and `HELD` principal, calculates `companyAmount = floor(stakeAmount * 700 / 10_000)`, leaves `stakeAmount - companyAmount` in Game Treasury, and sends the company amount through the fixed Vault to the fixed Company Treasury. The principal state changes once to `LOSS_ALLOCATED`; a replay is rejected. All transfers and ledger updates are atomic. Rounding dust stays in Game Treasury, so the company never receives more than 7%. For example, a 100 AUC losing stake becomes 93 AUC Game Treasury liquidity and 7 AUC Company Treasury allocation. The Company Treasury is a separate contract segment; this implementation does not add an owner withdrawal function or authorize an immediate transfer to a personal wallet. The existing public demo remains DEMO_AUC and is not converted to real AUC play. Deposits, winning-round charges, jackpot contribution and withdrawal fee remain separate unresolved policies. This branch change is not a production authorization; independent security/legal review, complete CI and testnet rehearsal remain required.

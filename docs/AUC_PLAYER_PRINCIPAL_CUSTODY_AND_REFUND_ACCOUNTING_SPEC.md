# AUREON AUC — Player Principal Custody and Refund Accounting Specification

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **ACCOUNTING SPECIFICATION ONLY — NO STAKE OR REFUND CODE ENABLED**

## 1. Purpose

Define how player stake principal is distinguished from house liquidity, player winnings, company allocation, jackpot funding and Player Protection claims. This is a prerequisite for safely integrating AUC into the existing game and for adding more games on the same platform.

This document does not select a final custody contract, fee policy, game paytable, randomness provider or legal ownership treatment. It does not authorize real-value wagering or modify the live DEMO_AUC game.

## 2. Non-interchangeable money categories

Every AUC amount must belong to one explicit accounting category. A display balance or a single database number must never combine these categories without a traceable breakdown.

| Category | Meaning | May be used as game liquidity? |
|---|---|---|
| Player stake principal | Amount paid by a player for a specific accepted round | No, until a published rule proves a portion is earned by the house |
| Player refund liability | Principal owed back because a round is void, cancelled after custody, or otherwise refundable | No |
| Player winnings liability | Exact result-derived amount owed to a player | No; it must be funded to Player Protection |
| Game Treasury free liquidity | House-owned, unencumbered funds available to reserve maximum outflow | Yes, after all commitments and buffers are deducted |
| Company allocation | Amount earned under the frozen 7% policy | Only after the exact basis and accounting event are finalized |
| Jackpot allocation | Separately funded prize reserve | No use for ordinary game liquidity |
| Player Protection reserve | Actual tokens backing recorded player liabilities | No; only the matching player may claim the funded amount |
| Pending transfer / reallocation | Funds committed to an outgoing operation not yet finalized | No |

A player stake is not automatically company revenue or house capital merely because the token arrived at a contract.

## 3. Current compatible ingress candidate

The current AUC token permits protected segment inflows only from the fixed Treasury Vault. It does not permit a player to transfer directly into Game Treasury. The current Vault has no player deposit function, and Game Treasury has no stake custody or refund function.

The existing documented candidate is a player-called Vault ingress:

1. Game Treasury creates a unique round with immutable player wallet, stake amount, game/rules version and maximum player outflow.
2. Maximum outflow exposure is reserved before accepting stake.
3. Player approves the fixed Vault for the exact stake amount.
4. Player calls the Vault ingress with only round ID and amount.
5. Vault derives player identity from `msg.sender`, verifies the round's frozen terms, pulls exact AUC, forwards exact AUC only to fixed Game Treasury, and calls its fixed callback.
6. Game Treasury records the stake only after verifying the callback, round state, player, amount and unique deposit ID.
7. Any failed transfer, callback or exact-balance check reverts the entire transaction.

This candidate is compatible with the current token routing rule but is not implemented or approved. The temporary Vault balance must never count as treasury reserve or change owner segment-budget counters.

## 4. Required principal subledger

If principal is forwarded into Game Treasury, the accounting must track it separately from house liquidity. Minimum logical fields:

Per round:
- unique round ID and unique deposit ID;
- immutable player reference and frozen player wallet;
- exact stake amount in AUC base units;
- custody transaction hash / canonical deposit evidence;
- principal disposition state;
- exact refundable principal amount;
- exact amount, if any, proven earned by the house under the published game rules;
- refund transaction reference and terminal marker.

Aggregate:
- `totalPrincipalHeld`: principal still held for unresolved rounds;
- `totalRefundLiability`: amount currently owed back to players;
- `totalPrincipalReturned`: cumulative principal returned;
- `totalPrincipalReleasedToHouse`: cumulative amount lawfully reclassified as house-owned under finalized rules;
- `pendingPrincipalOutflow`: principal refunds committed but not yet completed.

Required invariant:
`totalPrincipalHeld + totalPrincipalReturned + totalPrincipalReleasedToHouse` must reconcile to cumulative successfully received stake principal, adjusted only for explicitly modeled terminal outcomes. The implementation must define the exact treatment for each terminal state; no unclassified remainder is permitted.

Do not use a backend table as the authoritative ledger. It may index on-chain state and events.

## 5. Round principal state machine

The eventual implementation must express distinct, one-way transitions. Suggested logical states:

- `NONE`: no round.
- `EXPOSURE_RESERVED`: maximum player outflow reserved; no stake custody yet.
- `STAKE_PENDING`: exact player transaction submitted but not yet canonically confirmed, if the custody design needs an asynchronous confirmation state.
- `STAKE_CONFIRMED`: exact stake custody proven and frozen.
- `RESULT_PENDING`: round awaits valid result proof/finality.
- `RESULT_FINALIZED`: immutable result and exact principal disposition established.
- `REFUND_DUE`: deterministic void/refund condition proven; exact refund liability exists.
- `REFUNDED`: exact principal returned once to frozen wallet.
- `PRINCIPAL_RELEASED`: exact principal portion has been lawfully reclassified under finalized rules.
- `DISPUTED`: unresolved evidence; protected funds and exposure remain reserved.
- `CANCELLED`: only before any stake is accepted, unless a separate proven refund transition is completed.

A round cannot jump directly from `STAKE_CONFIRMED` to `CANCELLED` and thereby erase principal. A timeout alone is not proof that a transaction failed or that a refund is due.

## 6. Refund rules and authorization

A refund must be derived from a deterministic, versioned policy and paid to the wallet frozen at round opening.

- No refund function accepts a caller-selected recipient or arbitrary amount.
- A refund ID is unique and can be consumed only once.
- A backend/admin cannot turn an unproven loss into a refund or change the refund amount.
- The refund source must be a contract that actually holds the corresponding unencumbered principal.
- If the stake was moved or partly allocated, the source must be proven solvent before the refund route is enabled.
- A failed transfer reverts the refund state transition.
- Reorgs and ambiguous transaction timeouts are reconciled against canonical chain state before retry.
- Disputed rounds retain their principal and exposure reservations until a defined resolution path completes.

The exact conditions for void, provider failure, player cancellation, timeout, reorg and dispute must be specified before implementation.

## 7. Separation from winnings and Player Protection

Principal refunds are not winnings. A winnings claim must only represent a result-derived payable amount that has been funded through the dedicated atomic Game Treasury → Vault → Player Protection route.

Do not combine principal and winnings in one claim amount unless a reviewed paytable and settlement design explicitly define a single gross player return and preserve a machine-verifiable breakdown. Preferred accounting records distinct components:
- returned principal;
- non-jackpot prize;
- jackpot prize (if any);
- any separately approved fee or allocation.

Player Protection must not record an unfunded liability merely because a game round ended. Conversely, Game Treasury must not mark an obligation funded until the exact AUC has arrived and the matching Player Protection liability is created atomically.

## 8. Liquidity equation and double-counting prevention

If player principal is held in Game Treasury, a conservative candidate free-liquidity calculation is:

`available = max(0, G - R - O - S - B_G - P_G)`

Where:
- `G`: actual Game Treasury AUC balance;
- `R`: open-round maximum player-outflow exposure;
- `O`: finalized but not yet funded winnings obligations;
- `S`: player principal held for return/refund or otherwise not house-owned;
- `B_G`: approved operating buffer;
- `P_G`: pending source-side reallocation.

The final formula must be reconciled with the exact payout model. If maximum outflow already includes returned principal or refund paths, do not subtract the same obligation twice. If principal remains in a separate escrow, do not subtract it from Game Treasury's balance a second time. The accounting specification must state the mutually exclusive terminal paths and prove the resulting equation with examples and invariants.

## 9. Allocation and fee policy hold points

Previously discussed policy direction includes a 7% AUREON/company share and a 93% player distribution pool, plus a separate 1% withdrawal/network fee and a possible 1% carve-out from the company share to jackpot. These figures are not sufficient to implement arithmetic.

Before code, freeze:
- what "incoming" means and whether the 7% applies to gross stake, net loss, or another base;
- what "winnings" means and whether 7% is withheld from a gross prize or accounted separately;
- whether player principal is returned before or after any allocation;
- whether the 93% is a payout pool, an RTP target, or a per-round distribution cap;
- jackpot carve-out base and whether it is funded before or after company allocation;
- withdrawal fee payer, base, rounding, destination and whether it is paid on top or deducted;
- minimum stake, maximum stake, dust and integer rounding rules.

No contract may hard-code these rates or imply that a stake loss automatically produces a 7% revenue event until the exact bases and accounting sequence are reviewed and approved.

## 10. Required tests

### Custody ingress
- Player can deposit only for their own open round.
- Round, wallet, stake, game version and maximum exposure are immutable.
- Exact amount only; no arbitrary player, token or destination inputs.
- Duplicate deposit / replay rejected.
- Player balance decreases exactly by stake; Game Treasury increases exactly by stake; Vault transit returns to its baseline.
- Vault owner budget and reserve counters do not change during player-funded ingress.
- Callback failure, token failure, wrong balance delta and reentrancy revert all state and token changes.
- Concurrent deposits for one round cannot both succeed.

### Principal accounting and refunds
- Stake principal never counts as free house liquidity before lawful disposition.
- Every confirmed stake has exactly one principal ledger record.
- Refund amount cannot exceed refundable principal.
- Refund recipient equals frozen round wallet.
- Duplicate refund and replay fail.
- Refund transfer failure rolls back state.
- Loss, win, void, timeout, dispute and reorg paths each produce the specified exact terminal accounting.
- Cumulative received principal reconciles to held + returned + lawfully released categories.
- Fuzz round ordering and concurrent refunds while preserving aggregate invariants.

### Cross-system integration
- Principal refund never creates a Player Protection winnings liability.
- Winnings funding never consumes principal/refund liabilities.
- Game Treasury exposure and obligation counters remain solvent under concurrent rounds.
- One game's principal and liabilities cannot be spent by another game adapter.
- Backend retries reconcile canonical transaction state before resubmission.

## 11. Implementation gates

1. Select and review the principal custody location and exact Vault ingress architecture.
2. Freeze all principal disposition paths and refund conditions.
3. Freeze game/paytable rules, maximum player outflow and proof finality.
4. Freeze the 7% / 93% / jackpot / withdrawal-fee calculation bases and rounding.
5. Implement custody ingress and principal subledger with no winnings payout enabled.
6. Implement deterministic refund path and adversarial tests.
7. Integrate the already specified atomic winnings funding and Player Protection claims.
8. Run full Hardhat regression and Sepolia rehearsal with test assets.
9. Obtain independent security review before any real-value release.

## 12. Verified current status

The current Vault has no player stake-ingress method. Game Treasury and Player Protection remain locked shells for these functions. The existing round ledger library is transfer-free and does not implement custody, refund, or production authorization. No AUC contract is deployed or funded by this work. No wallet connector or live game code has been changed.

This specification is a design control, not a production contract, audit, legal opinion, or authorization to accept wagers.

# AUC — Post-Round Stake Allocation, Refund and Fee Accounting Draft

Status: **POLICY DESIGN ONLY — NOT APPROVED, NOT IMPLEMENTED, NOT AUDITED**

This document separates the accounting questions that must be answered before AUC game-round contracts can safely move value. It does not authorize wagering, custody, transfers, payouts or deployment.

## 1. Fixed constraints to preserve

- AUC maximum and initial supply: 100,000,000; no future mint function.
- Company share concept: 7% of incoming amounts and 7% of winnings, subject to a still-unresolved definition of each calculation base.
- Player allocation concept: 93% cap.
- Jackpot carve-out: 1% of the company's 7% share, not an extra 1 percentage point, unless a later written policy explicitly changes this.
- Withdrawal/network fee: separate from the company share; it must not silently reduce the 7% company allocation.
- Ordinary finalized player withdrawals must not require founder-wallet approval.
- All amounts use integer AUC base units. No floating-point arithmetic. Every rounding remainder must have a named destination and auditable event.
- The Sepolia demo treasury is not automatically the future real AUC treasury.

## 2. Separate accounting buckets — never net them together

Every round must track these independently:

1. **Player principal in custody** — stake actually received and attributable to a specific player and round. It is not free Game Treasury liquidity.
2. **Open-round exposure** — maximum possible player-directed outflow reserved before the stake is accepted.
3. **Finalized player prize obligation** — exact amount established by the verified result and still unpaid.
4. **Refund obligation** — exact principal amount owed because a round was validly voided or cancelled under the published rules.
5. **Company allocation** — earned amount under the approved fee base and order.
6. **Jackpot allocation** — amount carved from the company share under the approved jackpot rules; it must not be counted again as company-retained funds.
7. **Player Protection liability** — finalized funded player amount transferred into the protected claim system.
8. **Withdrawal fee** — separately calculated only when a withdrawal is actually requested/processed under its published rule.

A database label or backend event is not proof of custody, finality or payment. On-chain receipts and contract state are the financial source of truth.

## 3. Round lifecycle and principal treatment

### Before a round opens
- Freeze the player's wallet, stake amount, game version, paytable version, maximum player outflow and randomness protocol version.
- Reserve maximum exposure before accepting stake.
- Reject the round if available Game Treasury capacity cannot cover the full maximum exposure and approved buffers.
- The player must authorize the exact stake amount. No allowance for an unlimited or changing amount should be required by the ingress design.

### Stake ingress
- Confirm actual token balance deltas and the exact player/round/amount relationship.
- Record principal as restricted round custody, not as free balance or profit.
- A failed callback or any later step in the same atomic ingress transaction must revert the entire transfer.
- Never treat a browser message, wallet connection or backend flag as a deposited stake.

### Verified result
- A result is final only after the selected proof verifier and chain-finality policy accept it.
- A losing result may consume the stake only if the frozen game rules explicitly define that outcome and the custody/allocation rules permit it.
- A winning result must create a fixed, uniquely identified obligation derived from the immutable paytable and verified result. A caller must not supply an arbitrary payout.
- Unused exposure is released only after the result is final.

### Void, cancellation or dispute
- Before a round is allowed to consume principal, the rules must define exact void/refund conditions, timeout behavior and dispute evidence.
- A valid void creates a refund obligation for the exact principal amount still owed. It is not a game win, company revenue or jackpot contribution.
- Refunds must be funded from the recorded custody of that round or a separately designated, fully funded refund reserve. Never refund from an unrelated player's stake.
- Disputed rounds remain locked from irreversible allocation until resolved by the published process. No silent expiry may erase a player claim.

## 4. Fee arithmetic — keep bases explicit

The words “7% of incoming” and “7% of winnings” are not yet a complete formula. Before coding, policy must define:

- whether incoming means gross stake received, net amount after a separately identified charge, or another exact amount;
- whether the incoming 7% is deducted once at stake settlement or allocated at ingress;
- whether winnings means gross prize before any fee, net prize after principal return, or profit only;
- whether the incoming and winnings bases can both apply to the same round and, if so, how double charging is prevented;
- whether the 93% player cap applies to the incoming allocation, the prize allocation, or both as separate ledgers;
- the order in which jackpot carve-out, company retention, player amount and rounding are computed.

**No contract may infer these answers from a UI percentage or a backend setting.** The selected formula must be versioned and frozen into each round.

### Illustrative arithmetic only — not a selected policy

If a separately approved company base were 100 AUC:
- 7% company allocation = 7 AUC;
- 1% of that 7 AUC company share = 0.07 AUC jackpot carve-out;
- remaining company allocation = 6.93 AUC;
- the 93 AUC remainder is not automatically withdrawable until the approved player/prize rules say what liability it represents.

If an independently approved gross winnings base were 50 AUC:
- 7% of that base = 3.5 AUC;
- 46.5 AUC remains after that illustrative deduction.
This example does **not** decide whether the winnings base is gross prize, profit or principal-inclusive, nor whether this charge stacks with the incoming 7%.

## 5. Withdrawal/network fee

- Withdrawal fee is a separate rule, applied only to a valid withdrawal amount at the documented point in the claim lifecycle.
- It is not part of the 7% company share and must not be counted as company revenue unless a separate policy explicitly says so.
- The UI and receipt must show gross claim, fee, net received and fee destination.
- If the previously discussed 1% fee is retained, a 5 AUC gross claim would show 0.05 AUC fee and 4.95 AUC net; a 58 AUC gross claim would show 0.58 AUC fee and 57.42 AUC net. These are arithmetic examples, not confirmation that fee collection or destination is implemented.
- A claim must not be marked paid until the actual token transfer is confirmed on-chain. Failed transfers must leave the claim retryable and must not charge the fee twice.

## 6. Allocation and routing constraints

- The token restricts direct transfers into fixed segment addresses; the Vault is the intended route for treasury allocations.
- The current Vault has owner-governed timelocked segment releases, not a player settlement router.
- The current Game Treasury and Player Protection contracts are locked shells without the round, refund or claim ledgers described here.
- Therefore this policy draft does not propose bypassing token restrictions or using a backend wallet to imitate custody.
- Any future allocation must use fixed, verified segment identities and atomic balance-delta checks. Player principal must remain separately accounted while temporarily passing through the Vault.
- Transit balances must not count as Vault surplus, consume or increase unrelated segment budgets, or be exposed to owner reallocation.

## 7. Required invariants

1. Every accepted stake maps to exactly one immutable round and player.
2. No principal is counted simultaneously as free liquidity, company revenue and player liability.
3. A round can be refunded, consumed or settled only once.
4. A refund never exceeds the recorded refundable principal.
5. A payable result never exceeds the round's frozen maximum outflow.
6. Company share and jackpot carve-out reconcile exactly; jackpot is carved from company share, not added on top.
7. The 93% player cap is enforced against its explicitly approved base.
8. Withdrawal fees are separate, charged at most once, and reconciled to actual transfers.
9. Rounding dust has a deterministic, disclosed destination.
10. Every failed atomic operation leaves balances, obligations and claim states unchanged.
11. Founder approval is not required for ordinary finalized player withdrawals.
12. Backend reconciliation cannot create, alter or erase on-chain financial obligations.

## 8. Decisions that remain open

Do not implement value-moving logic until these are frozen:

- Exact meaning and base for “incoming 7%”.
- Exact meaning and base for “winnings 7%”.
- Whether both 7% calculations apply to the same round, and how overlap is prevented.
- Exact meaning and scope of the 93% player allocation cap.
- Whether stake principal is returned on a win, consumed on a loss, or split under a distinct principal rule.
- When and how company allocation becomes earned and transferable.
- Whether the jackpot carve-out is exactly 1% of company share and its destination/claim rules.
- Whether the 1% withdrawal fee remains, who receives it, and whether it is a fee on gross claim or net amount.
- Refund source, timeout, dispute authority and finality conditions.
- Integer rounding policy and examples at very small amounts.

## 9. Implementation gate

Only after the above choices are approved should the team:
1. turn this policy into a versioned formula specification with worked examples;
2. extend the round accounting model with separate principal and refund liabilities;
3. add property, fuzz, replay, reentrancy and rollback tests;
4. implement a transfer-free round ledger;
5. add the selected proof/finality verifier and atomic fixed-segment funding route;
6. obtain independent security review before any real-value rehearsal.

**Current status:** documentation only. No Solidity behavior, token balance, wallet, live demo or deployment was changed by this draft.

# AUREON Company Treasury — Governance and Withdrawal Boundaries

Status: **DESIGN ONLY — COMPANY ALLOCATION AND WITHDRAWAL LOGIC NOT IMPLEMENTED**

## Purpose

Company Treasury receives only the finalized company allocation produced by an approved, reconciled accounting process. It is separate from Game Treasury, Player Protection Reserve and Jackpot Treasury.

The current `AureonCompanyTreasury.sol` is a locked-balance shell. It cannot transfer AUC out. This document defines boundaries for a future implementation; it does not authorize any payment or deployment.

## Permitted inflows

Company Treasury may receive:
- an explicitly approved release from the Vault to its fixed segment address;
- finalized company revenue allocation after the applicable game/accounting period has been reconciled;
- other transparently documented funding sources approved under a separately published policy.

It must never receive funds by silently borrowing from Player Protection or Jackpot. Game Treasury must not be swept to Company Treasury merely because its current balance appears high; any surplus definition and release rule must be explicit, independently reconciled and tested.

## Accounting before allocation

No contract or backend should hardcode the previously discussed 7% incoming-stake share, 7% winnings share, 93% player allocation, possible 1% jackpot carve-out, or separate 1% withdrawal fee until a single formal accounting specification defines:
- the exact base for each percentage (gross deposit, accepted stake, settled stake, gross winnings, net winnings, or another defined amount);
- whether percentages apply sequentially or independently and whether jackpot is carved out of the company share;
- treatment of refunds, void rounds, chargebacks, failed deposits, bonuses and promotional credits;
- token denomination, precision, rounding direction and dust handling;
- when a round becomes final and how corrections are handled;
- the exact 24-hour accounting-cycle boundary, timezone/UTC convention and late-arriving events;
- how the immutable game ledger reconciles to on-chain balances and player liabilities.

The withdrawal fee must be accounted for separately from the company share and must not be described as an exact gas-cost reimbursement unless the actual fee mechanism supports that claim. Do not double-count it as company revenue or jackpot funding without an explicit approved rule.

## Withdrawal governance

A future company withdrawal workflow should:
1. identify the source as Company Treasury and the exact destination and amount;
2. verify the amount is within the contract's available company balance and approved policy limits;
3. show the request reason, request ID, current/projected balances, token, chain, destination, delay and estimated network fee;
4. require an explicit owner action from the founder's OKX wallet;
5. apply the configured delay and cancellation path before execution;
6. record proposal, approval, cancellation and execution transaction hashes;
7. mark a payment complete only after a successful on-chain receipt and balance reconciliation.

A user-interface click is not an on-chain approval. The connected wallet must display the exact transaction before the founder signs. No backend, browser, or admin panel may hold or request the founder's private key or recovery phrase.

The founder currently uses one OKX wallet as owner. This design does not silently require a second wallet or multisig. A single-owner arrangement has key-loss and compromise risks; recovery planning and independent review remain necessary before mainnet use.

## Prohibited flows

- Company Treasury cannot call a general-purpose sweep from Player Protection.
- Company Treasury cannot take earmarked Jackpot funds.
- Company Treasury cannot spend funds still reserved for pending Vault requests.
- No off-chain status may claim a transfer succeeded before the on-chain receipt is confirmed.
- No emergency Game Treasury release may be redirected to Company Treasury.
- No unreviewed owner function may bypass the segment's fixed purpose.

## Reporting and audit trail

The admin/reporting interface should make available:
- opening and closing balance per accounting period;
- finalized inflows by source and transaction hash;
- calculation inputs, formula version and reconciliation result;
- pending, cancelled and executed withdrawal requests;
- destination, amount, fees, transaction hashes and receipt status;
- corrections and incident notes, preserving prior records rather than silently overwriting them.

Reports should distinguish on-chain AUC from DEMO_AUC virtual balances. A testnet token balance is not proof of revenue, player liability coverage, market value or redemption capacity.

For the canonical company obligation buckets, future surplus formula, 24-hour period rules and withdrawal workflow gates, see [Company Treasury Accounting and Withdrawal Gates](./AUC_COMPANY_TREASURY_ACCOUNTING_AND_WITHDRAWAL_GATES.md).

## Implementation gates

Before enabling company withdrawals:
- approve and publish the accounting formula and cycle rules;
- implement immutable, replay-safe finalized allocation records;
- prove that only Company Treasury's own available balance can be withdrawn;
- test role checks, delay, cancellation, pending reservations and failed-transfer rollback;
- independently review contracts, backend reconciliation and admin controls;
- complete applicable legal and tax review.

**Current state:** no company payout is enabled. The segment remains a locked-balance foundation.

# AUREON Principal Liability Transition Audit

Status: policy-neutral engineering gate; no financial transition is authorized by this document.
Branch: token/auc-sepolia-foundation
Date: 2026-12-14

## Verified current implementation

- The Treasury Vault accepts exact player stake ingress and forwards the same amount to the fixed Game Treasury in one atomic transaction.
- Game Treasury records one immutable principal record per round, with the frozen player reference, wallet and amount. Only the configured Vault can create the record.
- The controller confirms stake only through the configured Vault boundary.
- Game Treasury tracks aggregate HELD, ALLOCATED, REFUNDABLE and REFUNDED counters. Only the HELD receipt transition is currently implemented.
- Free Game liquidity subtracts HELD + ALLOCATED + REFUNDABLE from the Game Treasury token balance and reverts if the balance is below that protected amount.
- The controller releases maximum exposure on finalization. A zero payable result becomes LOSS_FINALIZED and creates no player winnings claim.
- A new regression test verifies that zero-payable finalization does not silently consume the player's principal: principal remains HELD and excluded from free liquidity.

## State/authority matrix

| Principal state | Current meaning | Implemented transition | Required authority/evidence before future transition |
|---|---|---|---|
| NONE | No principal receipt exists | NONE -> HELD only | Fixed Vault; exact receipt, frozen round terms and atomic token balance deltas |
| HELD | Principal received and still protected | Receipt only | A future terminal decision must identify whether this is a normal result allocation or a void/refund |
| ALLOCATED | Reserved for a separately defined accounting destination | No transition | Exact economic policy, destination, amount split, authorization and atomic transfer/ledger reconciliation |
| REFUNDABLE | Full principal is owed back after an authorized void | No transition | Explicit terminal VOID_REFUNDABLE controller state, deterministic criteria, evidence and authority |
| REFUNDED | Principal refund has been paid | No transition | One-time full payment to frozen wallet, exact sender/recipient balance deltas and replay protection |

This table is a review map, not a decision to allocate or refund principal in any particular outcome.

## Required invariants

1. A round can create at most one principal receipt.
2. A principal receipt is always tied to the round's immutable player wallet, player reference and amount.
3. HELD, ALLOCATED and REFUNDABLE principal must remain fully backed by Game Treasury token balance under the current free-liquidity model.
4. Principal must never be counted as free Game liquidity or reused as backing for another round's maximum player-outflow exposure.
5. No result finalization, including a zero-payable loss, may itself mutate principal state.
6. A refund can only pay the frozen wallet, for the full recorded amount, once.
7. Every future state transition and corresponding token movement must be atomic. A failure at any external-call boundary must roll back both token movement and all affected principal/round aggregates.
8. Aggregate counters must reconcile to the sum of individual records in each state; historical refunded totals must not be confused with currently outstanding liabilities.
9. The pause policy must distinguish stopping new ingress from servicing already-matured refund or claim liabilities.
10. No backend assertion or frontend action alone can authorize a financial state transition.

## Open policy questions — deliberately unresolved

- What precisely happens to stake principal after an ordinary win or loss?
- Is any part of the stake principal allocated to the company, game pool, player pool or another segment, and at what exact stage?
- What are the exact bases, order and rounding rules for the 7% company share and 93% player distribution pool?
- Is the 1% withdrawal/network fee applied only at withdrawal, and how is it separated from the company share?
- Which objectively verifiable conditions produce terminal VOID_REFUNDABLE, including provider outage, timeout, reorg, dispute and prolonged pause?
- Which on-chain authority or proof verifier is allowed to finalize that void state?
- Does ALLOCATED mean a still-backed earmark inside Game Treasury or a completed transfer out? The current enum/counter alone does not define this accounting meaning.

No code may infer answers to these questions from enum names or product-language shorthand.

## Next implementation gates

1. Freeze the principal/economic policy in a versioned specification with worked base-unit and rounding examples.
2. Freeze the terminal void criteria and proof/authority boundary.
3. Define exact transition functions and counter equations for each allowed path.
4. Add invariant/property tests over multiple interleaved rounds, including partial failures and concurrent refunds.
5. Implement normal allocation and void refund only after the above are approved and independently reviewed.
6. Reconcile the Game Treasury principal subledger with Vault, Player Protection, Company Treasury and Jackpot balances/events.
7. Run both GitHub Actions workflows on the exact candidate commit and obtain independent security review.

## Release boundary

This audit does not authorize contract deployment, minting, real-value transfers, liquidity provisioning or live wagering. The AUC contracts remain a Sepolia test foundation. No private keys, seed phrases or wallet secrets are needed for this engineering work.

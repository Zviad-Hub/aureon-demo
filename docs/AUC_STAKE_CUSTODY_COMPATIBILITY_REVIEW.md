# AUREON — AUC Stake-Custody Compatibility Review

Status: **SOURCE-CODE REVIEW AND DESIGN OPTIONS — NO DEPOSIT ROUTE IMPLEMENTED**

## 1. Verified current constraint

The current fixed-supply AUC token records the four Vault segment recipients at construction. Its `_update(from, to, amount)` rejects every transfer whose destination is one of those segment contracts unless the sender is the Treasury Vault.

Consequences:

- A player cannot send AUC directly to Game Treasury with `transfer`.
- A player cannot bypass that restriction with `transferFrom`.
- A player may transfer AUC to the Vault because the Vault itself is not a segment recipient, but the current Vault has no player deposit/stake entrypoint.
- The current Vault's `requestTransfer` is owner-only, timelocked (48 hours normally, 10 minutes for its capped Game emergency path), and consumes preconfigured segment budget. It is not a player stake-deposit mechanism.
- The current segment base has no outbound transfer method. Game Treasury is a locked-balance shell.

Therefore **the current contracts do not provide a player stake custody or refund path**. The game must not accept a real AUC stake on the strength of a frontend/backend notification.

## 2. Why this matters to liquidity accounting

A player's stake principal is not automatically house liquidity. If player principal is ever held at Game Treasury, the ledger must track it as a separate protected amount (for example, `S`, player principal/refund liability) and exclude it from free game liquidity.

A future available-balance model may therefore need to be:

`available = max(0, G - R - O - S - B_G - P_G)`

Where:

- `G`: actual Game Treasury AUC balance;
- `R`: open-round maximum player-outflow exposure;
- `O`: finalized but not yet atomically funded player obligations;
- `S`: player principal held for return/refund or otherwise not owned as free house liquidity;
- `B_G`: protected Game Treasury operating buffer;
- `P_G`: pending source-side reallocation reservation.

The exact treatment of principal depends on the selected custody and game economics. Do not subtract or count the same principal twice if the chosen design keeps it in a separate escrow contract.

## 3. Candidate architecture — Vault-mediated atomic stake ingress

One candidate that preserves the token's current “only Vault sends to a segment” rule is a dedicated, narrowly scoped Vault ingress operation:

1. Player approves the fixed Vault to spend the exact stake amount.
2. Player calls a player-facing deposit method with a unique round ID.
3. In one non-reentrant transaction, the Vault pulls the exact amount from the player into itself.
4. The Vault forwards that exact amount only to the fixed Game Treasury segment.
5. The Vault checks exact balance deltas at both legs and calls a fixed Game Treasury callback carrying the round ID, player, amount and unique deposit ID.
6. Game Treasury accepts the callback only for an existing round with matching frozen player/stake terms and an unused deposit ID.
7. Any failed check reverts the entire transaction, including both token transfers and round state.

Important safeguards if this candidate is selected:

- The player-funded transit must not increase Vault treasury reserve availability.
- It must not consume or modify owner-configured segment budgets, `segmentPending`, `segmentReleased`, or `pendingReserved`.
- The ingress method must route only to the immutable Game Treasury recipient and must not accept arbitrary token/source/destination.
- Pause and reentrancy behavior must be explicitly defined.
- The Vault must not treat a player deposit as a treasury reserve contribution or as surplus.
- The round's maximum exposure must already be reserved before stake acceptance.
- Game Treasury must separately account for player principal/refund liability so it cannot be spent as house liquidity.
- The callback and exact balance checks must be atomic; a backend receipt alone is insufficient.

This is a design candidate, not an approved or implemented interface. It adds a new player-facing function to the Vault and requires a full security review of its interaction with owner timelocks and reserve accounting.

## 4. Other architecture paths

### A. Separate stake escrow contract

A separate escrow could custody player principal and enforce player refunds. However, under the current token rule it cannot directly transfer AUC into Game Treasury because the token permits segment inflows only from the Vault. A separate escrow therefore needs an explicitly designed settlement route; it does not solve the problem by itself.

### B. Change the token's segment-transfer rule before deployment

The token source could be redesigned to recognize a narrowly fixed stake router, but the current token has no setter or upgrade path. Any such change must be made before deployment, with immutable routing, explicit threat analysis, and new adversarial tests. It weakens or changes the current “Vault-only segment funding” invariant and must not be added casually.

### C. Keep player principal outside Game Treasury

A separate custody model may hold principal outside the game liquidity pool and use Game Treasury only for house-funded awards. This can simplify the meaning of `G`, but still requires a verified, atomic custody/refund protocol and a clear allocation of stake, fees, principal return and winnings.

No option is selected in this document.

## 5. Required decisions and tests before implementation

- Define who legally/economically owns stake principal while a round is open.
- Define whether the stake is returned on a loss, included in payout on a win, or split into fee/house/player portions.
- Define confirmation, reorganization, timeout, dispute and refund rules.
- Define whether stake is held in Vault transit, Game Treasury, or a separate escrow.
- Prove that player principal cannot be counted as free liquidity or paid twice.
- Test exact token balance deltas, wrong round/player/amount, duplicate deposit IDs, failed callback rollback, reentrancy, pause, concurrent deposits, and refund replay.
- Reconcile all stake/refund state from canonical on-chain receipts, never backend-only records.

## 6. Current safety boundary

No stake-ingress Solidity function has been added. The AUC token, Vault and segment shells are unchanged. The arithmetic library has not yet been extended to include player-principal liabilities. No AUC contract has been deployed or funded by this work, and the live DEMO_AUC game remains unchanged.

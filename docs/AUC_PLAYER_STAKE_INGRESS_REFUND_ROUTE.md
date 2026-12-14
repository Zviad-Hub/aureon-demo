# AUREON Player Stake Ingress and Principal Refund — Proposed Contract Route

Status: implementation specification draft; NOT deployed, audited, or production-ready.
Branch: token/auc-sepolia-foundation
Date: 2026-12-14

## Decision boundary

This document proposes a narrow player-funded ingress route that preserves the token's fixed-segment restriction. It does not authorize deployment, live wagering, token transfers, or changes to the production demo.

The current token permits a player to transfer AUC to the Vault, but rejects direct transfers to protected segment contracts unless the Vault is the sender. Therefore the proposed route is:

Player wallet -> (exact ERC-20 allowance) -> Treasury Vault -> fixed Game Treasury segment.

The Vault is the only ingress router. No player is permitted to send directly to Game Treasury.

## Required preconditions

1. The round has already been opened and frozen by the round controller with player reference, player wallet, game/rules/config snapshot and declared stake amount.
2. The calling wallet is exactly the wallet frozen in that round.
3. The supplied amount equals the round's stored stake amount; no caller may substitute a smaller/larger amount.
4. The round is in the sole state that accepts stake ingress and has not previously received stake.
5. The Vault, controller and Game Treasury have been one-time bound to each other and to the same AUC token.
6. The Vault is not paused; the Game Treasury is not paused; the round is not expired, disputed, cancelled or already finalized.
7. The player has approved only the exact stake amount to the Vault. The player-facing client should request exact approval, not an unlimited allowance.

## Atomic ingress transaction

A proposed Vault method, e.g. `depositRoundStake(roundId, exactAmount)`, must perform all steps in one transaction:

1. Resolve the round from the one-time configured controller; do not accept player wallet, player reference, or stake amount as trusted independent arguments.
2. Require `msg.sender` equals the frozen player wallet, `exactAmount` equals frozen stake, and round status is `OPEN`.
3. Require no prior stake receipt for this round and no replayed deposit identifier.
4. Snapshot Vault and Game Treasury token balances.
5. Call `safeTransferFrom(msg.sender, address(this), exactAmount)`; require the Vault balance delta is exactly `exactAmount`.
6. Call `safeTransfer(address(gameTreasury), exactAmount)`; require the Vault returns to its prior balance and Game Treasury balance delta is exactly `exactAmount`.
7. Game Treasury records the principal under the immutable round ID, player reference, frozen wallet and exact amount. Only the configured Vault may record; duplicate round receipts revert.
8. Controller transitions the round from `OPEN` to `STAKE_CONFIRMED` only after verifying the Game Treasury's recorded principal exactly matches the frozen round.
9. Emit a receipt event binding round ID, player wallet, amount and token.
10. Any failure reverts the entire transaction, including transferFrom, forwarding, principal record and round-state transition.

No standing allowance from the Vault to Game Treasury is needed: the Vault is the token sender and should transfer the exact amount directly.

## Principal subledger and refund

Game Treasury must keep principal separate from game liquidity, maximum player-outflow exposure, winnings, company revenue and jackpot funds.

Each round principal record should contain:
- immutable round ID;
- player reference and frozen player wallet;
- exact gross principal received;
- principal state: `HELD`, `ALLOCATED`, `REFUNDABLE`, or `REFUNDED`;
- immutable rules/config version reference;
- timestamps and terminal reason.

Refunds must not be inferred from a frontend request or a trusted backend assertion. A refund is allowed only after the controller has moved the round into an explicit terminal `VOID_REFUNDABLE` state under the documented timeout/dispute/pause policy.

A proposed refund transaction must:
1. be callable by the frozen player wallet or permissionlessly to the frozen wallet;
2. read the immutable principal record and controller terminal state;
3. require principal state `REFUNDABLE` and not previously refunded/allocated;
4. mark the principal `REFUNDED` before the external token transfer;
5. transfer exactly the gross principal to the frozen wallet;
6. verify exact sender and recipient balance deltas;
7. revert atomically on any failure.

No owner-chosen recipient, partial refund, duplicate refund, owner sweep, or use of principal to satisfy a winnings claim is allowed. A pause may stop new ingress and rounds, but must not silently confiscate or redirect a matured refund liability.

## Important unresolved policy gates

This route intentionally does not decide:
- whether a player's stake principal is returned after a normal loss, consumed into game/company accounting, or partially allocated;
- how the agreed 7% company share on incoming stake is calculated, at what point it is booked, or how the 93% player pool is defined;
- how the 1% withdrawal/network fee is kept separate from company revenue;
- whether jackpot funding is carved from the company share and its exact basis;
- the exact conditions, deadlines, and authority for `VOID_REFUNDABLE`, disputes, provider outage, reorg and timeout;
- whether deposits are denominated in AUC base units or a different game credit denomination.

These values and transitions must be frozen before writing settlement code. In particular, do not silently treat the entire stake as a player liability after a normal loss or as company revenue at round opening.

## Required adversarial tests

- wrong player wallet, wrong round, wrong amount, zero amount, wrong token and wrong controller;
- no/insufficient allowance, expired round, paused Vault, paused Game Treasury;
- duplicate ingress, replay, two concurrent rounds, and interleaved deposits;
- transferFrom failure, forwarding failure, non-standard/fee-on-transfer token, balance delta mismatch;
- principal record failure and controller transition failure must revert both token transfers;
- refund before terminal void, after allocation, duplicate refund, wrong recipient and partial refund;
- reentrancy at token transfer boundaries;
- exact conservation: player debit = Game Treasury principal receipt; on void, Game Treasury debit = frozen-wallet credit;
- principal cannot be counted as winnings, company revenue, jackpot or free operating liquidity;
- all aggregate principal liabilities remain fully backed under interleaved ingress/refund operations.

## Implementation order

1. Add explicit controller read methods for frozen player wallet, player reference, stake amount and status, plus a single atomic stake-receipt transition.
2. Add a Game Treasury principal subledger with Vault-only receipt and controller-gated allocation/refundable state transitions.
3. Add Vault one-time controller/Game Treasury bindings and exact-delta ingress route.
4. Add the refund route only after terminal void policy is specified.
5. Add adversarial tests and invariant checks for each contract boundary.
6. Only then integrate the ledger and proceed to atomic winnings settlement.

## Hard stop

Until ingress, principal allocation, refunds, randomness proof/finality, settlement and fee arithmetic are implemented and independently reviewed, this remains a Sepolia test foundation only. Do not enable real-value wagering.

## Implementation status update — 2026-12-14

The ingress portions described above are now implemented on `token/auc-sepolia-foundation`:

- Controller has one-time Vault binding, frozen stake-term reads and Vault-only confirmation; legacy verifier-only confirmation is disabled.
- Game Treasury records one immutable principal receipt per round, only from the configured Vault.
- Vault performs exact-allowance, exact-balance-delta player ingress and forwards the stake to Game Treasury in the same transaction as principal recording and round confirmation.
- Game Treasury exposes `availableGameLiquidity()`, which conservatively excludes HELD, ALLOCATED and REFUNDABLE principal and fails closed if the protected principal amount is not backed.
- Round opening uses this free-liquidity value before reserving maximum player outflow.
- The contract and foundation GitHub Actions workflows both passed for code commit `1d19ebddd160cf120999fff61a1877a0a25770dd`. The checklist documentation was then updated in a docs-only commit.

Still NOT implemented: any principal allocation transition, terminal `VOID_REFUNDABLE` transition, player principal refund transfer, normal-loss accounting, randomness proof verification, or winnings payout. The unresolved policy gates above remain hard stops; this update does not authorize deployment or real-value play.

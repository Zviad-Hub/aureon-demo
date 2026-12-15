# AUREON — Atomic Player Stake Ingress Flow (Interface Draft)

Status: **DESIGN ONLY — NOT IMPLEMENTED, NOT AN ABI, NO LIVE STAKES**

## 1. Design objective

Define a player-initiated stake-ingress path that preserves the current AUC token invariant:

> AUC may enter one of the four fixed Treasury segments only from the fixed Treasury Vault.

The player must not be able to deposit to an arbitrary segment, choose a destination, or make a frontend/backend notification count as custody proof.

This document proposes a Vault-mediated atomic route for review. It does not authorize implementation, deployment, or real-value play.

## 2. Proposed flow

### Preconditions

1. Game Treasury has created a unique round for the calling player.
2. The round's player wallet, exact stake amount, game/paytable versions and maximum player outflow are frozen.
3. The maximum outflow exposure has already been reserved.
4. The round is in a state that permits one stake deposit.
5. The AUC token and fixed Vault/Game Treasury wiring have been verified.
6. The player has approved the Vault to spend the exact stake amount.

### Atomic transaction

The player calls the fixed Vault with the round ID and amount. The Vault derives the player from msg.sender; it does not accept a caller-supplied player address or destination.

1. Check Vault not paused and token/wiring configured.
2. Query the fixed Game Treasury for the round's expected stake, frozen player wallet, and whether stake ingress is currently permitted.
3. Require the caller is the frozen player wallet and the requested amount exactly matches the round's expected stake.
4. Derive a unique deposit ID from chain ID, Vault address, round ID and player; reject if already used.
5. Pull the exact AUC amount from the player into the Vault using safeTransferFrom.
6. Forward the exact amount from the Vault to its immutable GAME segment recipient using safeTransfer.
7. Check exact token balance deltas at the player, Vault and Game Treasury boundaries where supported by the standard token behavior.
8. Call a fixed Game Treasury callback carrying round ID, derived deposit ID, player and amount.
9. Game Treasury accepts only if the caller is the configured Vault, the round is still awaiting stake, and all frozen terms match; it records the deposit exactly once and moves the round to STAKE_CONFIRMED.
10. Emit a deposit event. The transaction commits only if every step succeeds.

Any failure reverts the token transfers and all state changes in the same transaction. A successful receipt is the custody evidence; a backend event or browser message is not.

## 3. Candidate interface responsibilities

These signatures are conceptual and must be reviewed before ABI freeze.

### Vault

depositPlayerStake(bytes32 roundId, uint256 amount)

- Derive player from msg.sender.
- Use only the immutable configured AUC token and fixed GAME recipient.
- Query the Game Treasury for expected round terms; do not accept player, token, recipient or arbitrary callback data from the caller.
- Pull from player and forward exact amount in one non-reentrant transaction.
- Keep player-funded transit separate from treasury reserve budgets and surplus.
- Derive and consume a unique deposit ID.
- Call the fixed Game Treasury callback.
- Revert everything on mismatch.

### Game Treasury

expectedStakeDeposit(bytes32 roundId, address player) view

Returns only the exact expected amount and whether the round can accept the deposit. It must not mutate state.

confirmStakeDeposit(bytes32 roundId, bytes32 depositId, address player, uint256 amount)

- Only the configured Vault may call.
- Verify round state, frozen player, exact amount, nonzero/unused deposit ID and expected custody terms.
- Record the stake once and emit an event.
- Must not create a win, payout or player withdrawal liability.

The final interface may combine or rename these methods after Solidity review.

## 4. Critical accounting separation

If the stake is forwarded into Game Treasury, it is player principal until the game rules determine its disposition. It is not free Game Treasury liquidity.

If the Game Treasury balance is G, open-round exposure R, finalized unpaid obligations O, protected player principal/refund amount S, approved buffer B_G, and pending reallocation reservation P_G, then the conservative candidate available balance is:

available = max(0, G - R - O - S - B_G - P_G)

The final formula must be reconciled with the exact custody and paytable model to avoid double-counting stake principal or returned principal inside maximum player outflow.

The Vault's temporary player-funded transit balance must never be treated as additional treasury reserve, budget headroom, or reallocation surplus. The ingress transaction must not change:
- pendingReserved;
- segmentPending;
- segmentReleased;
- segmentBudget;
- any owner timelock request or budget commitment.

The Vault must not expose a callback or reentrant path during transit that lets the temporary balance be counted as treasury funds.

## 5. Refund and post-round handling — separate unresolved work

This ingress flow only establishes custody. It does not yet define:

- the exact conditions and proof for void/refund;
- whether principal remains in Game Treasury or is held elsewhere after deposit;
- the player refund function and its one-time state transition;
- how a loss allocates stake among player return, company share and other policy buckets;
- how Game Treasury routes amounts to Vault and other fixed segments without bypassing token restrictions;
- how gross/net payout and returned stake are represented in the paytable and maximum-outflow reservation.

A refund must be paid only to the wallet frozen at round opening, exactly once, after the published void/refund condition is proven. A backend operator or owner must not enter an arbitrary refund amount or recipient.

## 6. Reentrancy and interaction safeguards

- The ingress entrypoint must use a reentrancy guard.
- Any Vault method that can allocate, release, or calculate free reserve must be prevented from using a transient player-funded balance during ingress.
- Game Treasury callback must be fixed-address-only and state-checked.
- No arbitrary external call, token address, segment address, player address or callback selector may be supplied by the caller.
- Exact balance-delta checks must reject fee-on-transfer or otherwise non-standard token behavior; the fixed AUC token is intended to be a standard ERC-20, but the check remains valuable.
- The player cannot deposit more or less than the exact frozen round stake.
- Duplicate round deposits, callback replays, concurrent calls and failed callbacks must not double-record or strand funds.
- Pause must block new ingress while preserving records and any already-funded player claims.
- No privileged bypass may turn an unconfirmed deposit into a confirmed stake.

## 7. Required tests before implementation can be accepted

### Happy path
- Player approves exact stake; Vault pulls and forwards exact amount; Game Treasury records one matching deposit.
- Player's balance decreases by exact amount; Vault's final balance returns to its pre-call baseline; Game Treasury increases by exact amount.
- No treasury budget or pending-request counter changes.

### Rejection and rollback
- Wrong player, wrong amount, unknown round, wrong state, already-deposited round, duplicate deposit ID.
- Token not configured, wrong Vault/Game Treasury wiring, paused Vault, insufficient allowance or balance.
- Token transfer failure, incorrect balance delta, callback revert, callback mismatch.
- Reentrant attempt during token transfer/callback.
- Owner budget request/execution attempts during any permitted callback path.
- Two concurrent deposit submissions for the same round.
- Chain retry after a timeout when the original transaction was actually mined.
- Round void/refund race with a pending stake deposit.

### Invariants
- Every confirmed stake corresponds to exactly one canonical Vault-to-Game Treasury transfer.
- No unconfirmed or reverted stake changes round state.
- The sum of protected player principal/refund balances is never counted as free house liquidity.
- Player-funded ingress never changes Vault treasury budgets or pending reserve commitments.
- No round can accept two stakes or have its stake player/amount changed after opening.

## 8. Recommendation for the next review

The Vault-mediated atomic ingress route is the most compatible candidate with the current fixed-recipient token rule, because it avoids weakening the token's segment protection and avoids introducing a second privileged token router.

However, it creates a temporary player-funded balance inside the Treasury Vault and still leaves refund and post-round stake allocation to design. Before implementation, the Vault must be reviewed for transient-balance isolation, reentrancy, pause behavior, and interaction with owner budget functions. The Game Treasury principal-liability model and refund path must be specified at the same time.

This recommendation is provisional, not an architecture approval. No code or ABI should be frozen until the ingress, refund, post-round allocation and round-exposure models are reviewed together.

## 9. Explicit safety boundary

No Solidity code was changed by this design draft. No player stake can currently be accepted by the AUC contract set. No AUC deployment, transfer, mint, payout, live game change or Mainnet action is performed or authorized. The current demo remains DEMO_AUC-only.

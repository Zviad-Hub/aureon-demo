# AUREON — Game Round Data Schema and Interface Draft

Status: **DESIGN ONLY — NOT A SOLIDITY ABI; NO REAL AUC ROUND CAN BE OPENED**

This document translates the round-exposure and Game Treasury / Player Protection specifications into a candidate data model. It intentionally does not implement Solidity, select randomness, define a paytable, or enable AUC wagering.

## 1. Non-negotiable accounting definitions

### 1.1 Maximum player outflow

For each accepted round, `maxPlayerOutflow` is the greatest total AUC amount that could leave Game Treasury for the player because of that round under the exact immutable paytable version.

It must include every player-directed component that the game promises to transfer from Game Treasury, including any returned stake principal, prize, bonus or other award **if** that component is paid from Game Treasury. The paytable and custody model must state whether a displayed multiplier is gross or net; never infer this from UI labels.

Do not reserve only the expected or average payout. Do not reserve only net profit if the actual token transfer includes returned stake or bonus. Do not subtract an unconfirmed player stake from required reserve capacity.

### 1.2 Stake principal is not free liquidity

The accepted stake and the Game Treasury's maximum prize exposure are separate accounting concepts. A stake is not available reserve capital merely because a browser says the player paid. The final custody model must identify where stake principal is held, when it becomes final, whether it is refundable, and how it is returned or allocated.

The exposure check must use independently verified liquid AUC and existing commitments. It must not count:
- unconfirmed deposits or stakes;
- DEMO_AUC balances;
- Player Protection funds;
- Jackpot or Company segment funds;
- Vault balances not yet released to Game Treasury;
- funds reserved for another open round or obligation.

## 2. Candidate immutable round record

Every accepted round must have one canonical record with the following fields. Names are conceptual and may change during ABI review.

| Field | Type / rule | Purpose |
|---|---|---|
| `roundId` | unique bytes32 | Global idempotency and replay boundary |
| `playerRef` | opaque bytes32 | Links to account without storing personal data |
| `playerWallet` | address | Frozen destination verified before round acceptance |
| `chainId` | uint256 | Prevents cross-chain replay |
| `gameTreasury` | address | Contract whose exposure is reserved |
| `aucToken` | address | Exact asset being accounted |
| `stakeAmount` | uint256 base units | Exact accepted stake, independently confirmed |
| `maxPlayerOutflow` | uint256 base units | Worst-case player-directed outflow for this round |
| `gameVersion` | bytes32 | Immutable game rules identifier |
| `paytableVersion` | bytes32 | Immutable payout schedule identifier |
| `randomnessProtocolVersion` | bytes32 | Exact proof protocol and verifier version |
| `randomnessRequestId` | bytes32 | Unique provider request / commitment reference |
| `roundNonce` | uint256 | One-time round nonce |
| `createdAt` | uint64 | Round creation time |
| `expiresAt` | uint64 | Deterministic expiry boundary |
| `status` | enum | Canonical lifecycle state |
| `resultCommitment` | bytes32 | Commitment to the finalized result, if protocol requires |
| `payoutAmount` | uint256 base units | Set only after proof verification and deterministic calculation |
| `settlementId` | bytes32 | Unique cross-contract funding reference, set once |
| `consumed` | bool / terminal marker | Explicit one-time settlement guard |

Do not put email, username, password, seed phrase, private key or other unnecessary personal data on-chain.

## 3. Candidate round lifecycle and permitted effects

| State | Meaning | Permitted accounting effect |
|---|---|---|
| `CREATED` | Terms assembled, not yet accepted | No stake debit, no payable result |
| `EXPOSURE_RESERVED` | Worst-case outflow reserved atomically | Increase open exposure once |
| `STAKE_CONFIRMED` | Exact stake independently confirmed | Record custody reference; do not treat unfinalized stake as free liquidity |
| `RANDOMNESS_PENDING` | Round bound to chosen proof protocol | Exposure remains reserved |
| `RESULT_FINALIZED` | Proof/finality checked; payout derived from immutable rules | Freeze result and exact payable amount |
| `SETTLEMENT_FUNDED` | Exact obligation atomically moved into Player Protection and liability recorded | Decrease Game obligation and increase Player Protection liability by the same amount |
| `LOSS_FINALIZED` | Verified loss / no payable award | Release exposure only after proof and finality |
| `VOID_PENDING_REFUND` | Published void condition met | Keep required refund/exposure protected |
| `REFUNDED` | Exact refund confirmed | Release remaining reservation once |
| `CANCELLED` | Cancelled before stake acceptance only | No stake debit or payable liability; release any pre-stake reservation once |
| `DISPUTED` | Proof, finality or accounting issue | Freeze release and funding until auditable resolution |

The canonical sequence is `RESULT_FINALIZED` followed by `SETTLEMENT_FUNDED` for a payable win; a finalized obligation remains in Game Treasury's `O` bucket until the atomic Vault handoff succeeds. A loss uses `LOSS_FINALIZED` and has no player-liability funding step. `CANCELLED` is permitted only before stake acceptance. A round cannot jump from `CREATED` to `RESULT_FINALIZED`, and no state transition may rely solely on a client callback.

## 4. Candidate contract interface responsibilities

These are responsibilities, not finalized Solidity signatures.

### Game Treasury

- **Open round:** accept immutable round terms, verify maximum exposure is covered, and reserve that exposure atomically before the stake is accepted.
- **Record stake confirmation:** accept only the exact independently verified custody reference and amount under the selected stake model.
- **Finalize round:** validate the selected randomness proof and finality policy; calculate payout from immutable game/paytable rules; reject caller-supplied arbitrary outcome or payout.
- **Release losing/unused exposure:** release exactly once only after a final outcome or completed void/refund path.
- **Fund player liability:** invoke the approved Vault-mediated atomic operation for the exact finalized settlement; never select an arbitrary recipient or amount.
- **Read-only views:** expose round state, aggregate open exposure, finalized unpaid obligations, buffer, pending reservations and eligible surplus.

### Treasury Vault

- Verify fixed Game Treasury and Player Protection segment identities and configured AUC token.
- Coordinate the atomic Game Treasury -> Vault -> Player Protection funding handoff.
- Transfer only the exact amount authorized by the Game Treasury's finalized settlement record.
- Revert the entire transaction if Game Treasury release, token movement or Player Protection liability recording fails.
- Keep ordinary segment budget release separate from the specialized settlement handoff; a general-purpose owner transfer must not be reused as a payout shortcut.

### Player Protection

- Accept only the fixed Vault-mediated funding path and a unique finalized settlement ID.
- Record the exact liability against the wallet frozen for that round.
- Reject duplicate settlement IDs, mismatched player/wallet/amount/token/chain, and underfunded or inconsistent accounting.
- Expose read-only liability and claim state.
- Pay only through the separately reviewed automatic claim process; no owner sweep or arbitrary rescue.

## 5. Core transition pseudocode

The following is explanatory pseudocode, not deployable code:

```text
openRound(terms):
    freeGameLiquidity = actualGameTokenBalance
        - openRoundExposure
        - finalizedUnpaidGameObligations
        - approvedGameBuffer
        - pendingSourceReallocationReservations
    require terms are complete and immutable
    require terms.maxPlayerOutflow > 0
    require roundId has never been used
    require verified player wallet is bound
    require game/paytable versions are approved
    require Game Treasury is not paused
    require freeGameLiquidity >= terms.maxPlayerOutflow
    atomically:
        store immutable round terms
        reserve maxPlayerOutflow
        set state = EXPOSURE_RESERVED

finalizeRound(roundId, proof):
    require round is in RANDOMNESS_PENDING
    require proof is valid for this chain, contract, round and protocol version
    require configured finality is satisfied
    outcome = deterministicPaytable(round.immutableTerms, proof)
    require outcome.totalPlayerOutflow <= round.maxPlayerOutflow
    atomically:
        store immutable outcome and exact amount
        mark result finalized
        convert exposure into finalized obligation / release unused exposure exactly once

fundPlayerLiability(roundId):
    require round is finalized and not disputed
    require settlementId has never been consumed
    require exact payable amount is funded and covered
    atomically through the fixed Vault path:
        release exact Game Treasury obligation
        transfer exact AUC to Player Protection
        create exact Player Protection liability for frozen wallet
        consume settlementId
        mark round settlement funded
```

No production function should be enabled until the actual custody model, proof protocol, paytable, buffer policy and contract interfaces are reviewed together.

## 6. Required invariants

1. Sum of open-round maximum outflows equals the Game Treasury open exposure counter.
2. Sum of finalized unpaid game obligations equals the Game Treasury obligation counter.
3. No round can be reserved, finalized, refunded or funded twice.
4. For every accepted round, `payoutAmount <= maxPlayerOutflow`.
5. A round's wallet, stake, game version, paytable version and max exposure never change after reservation.
6. A new round is rejected before stake acceptance if reserve coverage is insufficient.
7. Player Protection liability is created only in the same atomic transaction that funds it.
8. The same amount cannot remain as an unpaid Game Treasury obligation after it is recorded as a Player Protection liability.
9. A claim reservation does not create a second liability and does not double-subtract aggregate liabilities.
10. A transaction timeout is not proof of failure; reconciliation must inspect canonical chain state before retry.
11. A pause or proof failure never silently deletes a round, stake, reservation or player liability.
12. All monetary values use integer base units; rounding is explicit and versioned.

## 7. Required adversarial test cases

- Two players attempt to reserve the last available Game Treasury exposure concurrently.
- One player submits the same `roundId` twice with identical terms; the second call is idempotent.
- One player reuses a `roundId` with a changed wallet, stake, paytable version or max exposure; it reverts.
- A malicious caller supplies a winning grid, payout amount or win flag without a valid proof; it reverts.
- A valid proof yields an outcome whose total player outflow is exactly the maximum; it succeeds at the boundary.
- An outcome exceeds the reserved maximum by one base unit; it reverts.
- Stake confirmation is delayed, duplicated, reverted or reorganized; no unconfirmed amount becomes free liquidity.
- Randomness provider fails or times out; only the pre-published void/refund rule applies.
- A chain reorganization occurs before finality; no payout liability is created.
- The Vault transfer succeeds in an intermediate call but Player Protection accounting fails; the entire transaction reverts.
- Backend crashes after transaction submission; restart/reconciliation does not double-fund.
- A settlement callback is replayed after a successful funding; no second transfer or liability is created.
- A wallet is relinked after round opening; the open round remains bound to the original verified wallet.
- Fuzz sequences prove exposure, obligation and liability totals remain conserved.

## 8. Unresolved policy inputs — deliberately not guessed

- Whether stake is held by Game Treasury, separate escrow or another custody contract.
- Whether paytable values are gross payout including returned stake or net prize; exact maximum outflow must be derived accordingly.
- Exact symbol weights, paylines, joker rules, multipliers, RTP, jackpot combinations and max award.
- Randomness provider/protocol, verifier, finality threshold, timeout and void/refund policy.
- Game Treasury and Player Protection buffer values.
- Exact fee bases/order/rounding for the discussed 7% / 7% / 93% model and separate withdrawal fee.
- Whether and how network gas is sponsored for player claims.

## 9. Current implementation status

The repository's `AureonGameTreasury` and `AureonPlayerProtectionReserve` are locked-balance shells. The current Vault does not yet implement the specialized atomic game-settlement handoff. No round ledger, randomness verifier, AUC payout, player liability or claim function is enabled. The current game remains DEMO_AUC-only.

This draft must be reconciled with the existing round, exposure, settlement and liability specifications before Solidity interfaces are frozen.

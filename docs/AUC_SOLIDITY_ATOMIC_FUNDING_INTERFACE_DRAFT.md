# AUREON — Solidity Atomic Funding Interface Draft

Status: **DESIGN ONLY — PROPOSED SIGNATURES; NOT IMPLEMENTED OR AUDITED**

Branch baseline reviewed: `a3309fb60c0f0a63b976d13c4145e53faffbc175`.

This document translates the existing accounting and lifecycle specifications into narrow Solidity interface boundaries. It does not enable real AUC gameplay, funding, claims, withdrawals, or segment outflows.

Related specifications:
- `AUC_GAME_TREASURY_PLAYER_PROTECTION_INTERFACE.md`
- `AUC_ATOMIC_GAME_TO_PLAYER_PROTECTION_FUNDING.md`
- `AUC_GAME_ROUND_DATA_SCHEMA_AND_INTERFACE_DRAFT.md`
- `AUC_GAME_TREASURY_EXPOSURE_ACCOUNTING.md`
- `AUC_PLAYER_PROTECTION_LIABILITY_ACCOUNTING.md`
- `AUC_PLAYER_LIABILITY_STATE_MACHINE.md`
- `AUC_PLAYER_CLAIM_AUTHORIZATION.md`

## 1. Contract roles

| Contract | May do | Must never do |
|---|---|---|
| `AureonGameTreasury` | Own round state, exposure, exact finalized payable amount; transfer its own AUC to the fixed Vault for one finalized settlement | Accept caller-supplied payout or recipient during funding; pay arbitrary wallets; mark a result funded without the atomic handoff |
| `AureonTreasuryVault` | Orchestrate one fixed Game Treasury → Vault → Player Protection transfer in one transaction | Accept arbitrary source, destination, token, amount, or player wallet; treat transit funds as Vault surplus |
| `AureonPlayerProtectionReserve` | Record an exact liability after the fixed Vault has transferred the matching AUC | Accept liability creation from owner, backend, player, or any caller other than the fixed Vault |
| Backend / keeper | Submit a settlement ID and reconcile canonical chain state | Determine payout, change recipient, create liabilities, or treat a submitted transaction as paid |

The founder's OKX wallet remains the Vault owner for owner-governed Vault configuration and emergency controls. It is **not** a signer or approver for routine player claims. A separate claim authorization design is documented elsewhere and is not part of this funding interface.

## 2. Fixed wiring

The following relationships must be immutable after construction or one-time validated before enabling funding:

- Vault's `token` is the one AUC token.
- Vault's `segmentRecipient(GAME)` is the one Game Treasury.
- Vault's `segmentRecipient(PLAYER_PROTECTION)` is the one Player Protection contract.
- Game Treasury's `vault` is that same Vault.
- Player Protection's `vault` is that same Vault.
- Both segment contracts use the same AUC token as the Vault.
- Each segment's `expectedSegment()` matches its fixed Vault slot.

The existing token guard permits Game Treasury → Vault because the Vault is not a segment recipient, then permits Vault → Player Protection because the token explicitly allows transfers originating from the Vault. Direct Game Treasury → Player Protection remains blocked. This preserves the current token's direct-segment-transfer restriction.

No mutable setter may replace these addresses after funding is enabled.

## 3. Narrow interface proposal

The following is an ABI-level design sketch, not final Solidity source. Exact structs, custom errors, storage packing, and inheritance must be settled during implementation and tests.

### 3.1 Game Treasury callback

```solidity
interface IAureonGameTreasuryFunding {
    struct FundingData {
        bytes32 settlementId;
        bytes32 playerRef;
        address playerWallet;
        uint256 amount;
        uint32 policyVersion;
    }

    function releaseFinalizedSettlement(
        bytes32 settlementId
    ) external returns (FundingData memory data);

    function settlementState(
        bytes32 settlementId
    ) external view returns (uint8);

    function openRoundExposure() external view returns (uint256);
    function finalizedUnpaidObligations() external view returns (uint256);
    function pendingReallocationReservations() external view returns (uint256);
    function approvedOperatingBuffer() external view returns (uint256);
    function eligibleGameSurplus() external view returns (uint256);
}
```

Rules for `releaseFinalizedSettlement`:

1. Caller must equal the immutable configured Vault.
2. Settlement ID must exist and be in `RESULT_FINALIZED`.
3. It must not be disputed, voided, cancelled, refunded, or previously funded.
4. The payable amount, player reference, and wallet must come only from immutable finalized on-chain settlement storage—not callback arguments.
5. The amount must be nonzero and no greater than the round's reserved maximum exposure and finalized payable amount.
6. Mark the settlement as funding-in-progress / consumed before the token interaction (checks-effects-interactions); the transaction rollback restores state if any later step fails.
7. Transfer exactly the stored amount of AUC from Game Treasury to the fixed Vault.
8. Return the stored settlement ID, player reference, frozen player wallet, amount, and policy version.
9. Do not expose a generic `transfer(address,uint256)`, owner sweep, or arbitrary withdrawal function.

The existing Game Treasury shell has no such funding implementation yet.

### 3.2 Vault funding entry point

```solidity
interface IAureonVaultPlayerFunding {
    function fundFinalizedPlayerLiability(
        bytes32 settlementId
    ) external;

    event PlayerLiabilityFunded(
        bytes32 indexed settlementId,
        bytes32 indexed playerRef,
        address indexed playerWallet,
        uint256 amount,
        uint32 policyVersion
    );
}
```

Rules for `fundFinalizedPlayerLiability`:

- `settlementId` is the only caller-supplied business input. No amount, wallet, source, destination, token, or policy version is accepted from the caller.
- Any keeper may call it; the caller does not gain authority over settlement data.
- Use the Vault's fixed Game Treasury and Player Protection addresses and its fixed AUC token.
- Require token and reciprocal segment configuration to be complete and valid.
- Require Vault not paused and no other funding operation in progress.
- Set a dedicated `fundingInProgress` guard before making external calls. Owner budget requests and executions must reject while this guard is set.
- Snapshot Game Treasury, Vault and Player Protection token balances.
- Call the fixed Game Treasury's `releaseFinalizedSettlement(settlementId)`.
- Validate every returned field: returned ID equals requested ID; wallet is nonzero; amount is nonzero; policy version is recognized; source and destination remain the fixed contracts.
- Require Game Treasury's AUC balance decrease to equal the returned amount exactly.
- Require Vault's AUC balance increase to equal the returned amount exactly.
- Transfer exactly that amount from Vault to the fixed Player Protection contract.
- Require Player Protection's AUC balance increase to equal the amount exactly.
- Call the fixed Player Protection contract to record the exact liability.
- Require Vault's final AUC balance to equal its pre-operation balance. The Vault is a transit point, not a funding source for this operation.
- Clear the funding guard and emit the funding event.
- Any failed check, token transfer, or liability write reverts the entire transaction, including Game Treasury's state change and first token transfer.

**No general Vault release budget is consumed by this operation.** Those budgets govern the one-time initial allocation of Vault-held reserve assets to segments. This path moves already allocated Game Treasury assets through the Vault as a temporary atomic transit. It must not increment `segmentReleased`, decrement a segment budget, or make transient Vault custody appear as free Vault balance.

The Vault's normal owner-request accounting must continue to reserve `pendingReserved` for its own timelocked requests. Because transit is synchronous and the Vault balance returns to its pre-call value before the transaction ends, the transient amount must never be available to satisfy an owner request or surplus calculation. The explicit `fundingInProgress` guard prevents callbacks from using that transient balance.

### 3.3 Player Protection record callback

```solidity
interface IAureonPlayerProtectionFunding {
    function recordFundedLiability(
        bytes32 settlementId,
        bytes32 playerRef,
        address playerWallet,
        uint256 amount,
        uint32 policyVersion
    ) external;

    function totalOutstandingLiability() external view returns (uint256);
    function playerOutstandingLiability(address playerWallet) external view returns (uint256);
    function liabilityExists(bytes32 settlementId) external view returns (bool);
}
```

Rules for `recordFundedLiability`:

1. Caller must equal the immutable configured Vault.
2. Settlement ID must be nonzero and never previously recorded.
3. Player reference and wallet must be nonzero; wallet must match the wallet frozen by Game Treasury and returned through the Vault callback.
4. Amount must be nonzero.
5. The Player Protection token balance must be sufficient to cover the updated outstanding liabilities and approved buffer.
6. Increase the per-player and aggregate outstanding liability by exactly the amount.
7. Record the settlement ID as consumed, with a unique liability record.
8. Emit a liability-funded event.
9. No owner-only liability creation, arbitrary token transfer, sweep, or direct segment outflow.

The callback is safe only because it is callable exclusively by the fixed Vault, and the Vault has already verified the exact token balance delta in the same transaction. A backend row or event alone is never proof of funding.

## 4. Required atomic sequence

```text
Keeper
  |
  | fundFinalizedPlayerLiability(settlementId)
  v
Fixed Treasury Vault
  |
  | 1. lock funding operation; snapshot balances
  | 2. call fixed Game Treasury
  v
Game Treasury
  |
  | 3. verify RESULT_FINALIZED + exact stored terms
  | 4. mark funding-in-progress
  | 5. transfer exact AUC to Vault
  | 6. return frozen wallet + amount + policy version
  v
Fixed Treasury Vault
  |
  | 7. verify exact Vault balance increase
  | 8. transfer exact AUC to Player Protection
  | 9. verify exact Player Protection balance increase
  | 10. call fixed Player Protection recorder
  v
Player Protection
  |
  | 11. verify Vault caller, unique ID, solvency
  | 12. create exact per-player + aggregate liability
  v
Fixed Treasury Vault
  |
  | 13. verify its balance returned to pre-call value
  | 14. clear lock; emit one funding event
  v
Transaction succeeds — or every state and token movement reverts.
```

## 5. Accounting treatment

Immediately before funding, Game Treasury's obligation `O` includes the finalized unpaid amount.

On success:
- Game Treasury's `O` decreases by exactly `A`.
- Game Treasury token balance decreases by exactly `A`, checked by a pre/post balance snapshot.
- Vault's temporary balance increases by exactly `A` and then returns to its exact pre-call value.
- Vault's final token balance is unchanged by the transit.
- Player Protection token balance increases by exactly `A`.
- Player Protection outstanding liability `L` increases by exactly `A`.
- The settlement ID is consumed exactly once.

Thus the amount moves from a Game Treasury obligation to a funded Player Protection liability without an accounting gap or double count.

The funding path must not bypass the existing Game Treasury free-liquidity test:

`G - R - O - B_G - P_G >= E`

The Player Protection solvency test remains:

`eligiblePlayerSurplus = max(0, P - L - B_P - R_P)`

The incoming amount increases both Player Protection balance `P` and liability `L` by the same amount. It therefore does not create spendable surplus.

## 6. Pause and availability policy

- Vault pause blocks new Game Treasury → Player Protection funding handoffs.
- A blocked handoff leaves the finalized Game Treasury obligation intact; it does not erase, expire, or reassign the player's entitlement.
- Vault pause must not disable claims from liabilities that were already funded in Player Protection. Those claims belong to the Player Protection contract's separate claim path.
- Existing Player Protection claims must not require founder OKX approval or routine admin approval.
- Pause controls, emergency response, and any claim-signer revocation must be specified separately so that emergency protection does not silently confiscate or freeze an already funded player liability.

## 7. Mandatory implementation tests

Before any deployment or real-value use, tests must prove:

1. Only fixed Vault can call Game Treasury release callback.
2. Only fixed Vault can create Player Protection liabilities.
3. Arbitrary amount / recipient / token / source / destination cannot be supplied.
4. Unknown, non-final, disputed, void, refunded, cancelled, and already-funded settlement IDs revert.
5. Repeated funding call cannot move funds or create another liability.
6. Wrong wallet, wrong settlement ID, wrong policy version, zero amount, and over-exposure amount revert.
7. Game Treasury transfer failure reverts all state.
8. Vault → Player Protection transfer failure reverts the first transfer and Game Treasury state.
9. Player Protection record failure reverts both token transfers and all state.
10. Fee-on-transfer, rebasing, or otherwise non-exact token behavior is rejected by exact balance-delta checks. The intended AUC token must remain a standard non-rebasing ERC-20.
11. Reentrant callback attempts cannot invoke Vault budget requests, request execution, or another funding operation.
12. Vault balance returns to its exact pre-call value after success.
13. Vault's `pendingReserved`, segment budgets, and segment released totals are unchanged by this funding operation.
14. A pre-existing Vault pending owner request cannot consume or count transient transit funds.
15. Player Protection balance and liabilities remain solvent after success; any failure is fail-closed.
16. Pause blocks new handoffs but does not erase Game Treasury obligations or disable already-funded claims.
17. Full invariant and fuzz tests cover integer boundaries, duplicate IDs, multiple players, concurrent settlement IDs, and transaction rollback.

## 8. Decisions intentionally not invented

This interface does not decide:
- randomness provider, proof format, finality depth, or reorganization/void policy;
- stake custody or principal return;
- immutable paytable, maximum award, RTP, or odds;
- exact 7% / 7% / 93% calculation bases, rounding, and jackpot carve-out;
- Game Treasury and Player Protection buffer values;
- claim authorization key custody, limits, rotation, and incident response;
- production chain and independent security audit requirements.

These remain blockers before implementation can be enabled.

## 9. Current boundary

- This is a design document only.
- No Solidity contract code was changed by this document.
- Game Treasury and Player Protection remain locked-balance shells.
- No real AUC wager, settlement, liability, claim, withdrawal, or segment outflow is enabled.
- No Supabase, live game, token supply, wallet, deployment, or transaction was changed.

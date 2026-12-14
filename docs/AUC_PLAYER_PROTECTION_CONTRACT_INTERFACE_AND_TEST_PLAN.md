# AUREON AUC — Player Protection Contract Interface and Test Plan

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **PLAYER CLAIM LEDGER IMPLEMENTED IN ISOLATION — VAULT FUNDING ROUTE NOT IMPLEMENTED; NOT DEPLOYED**

This document translates the Player Protection design into a proposed contract boundary and an implementation/test sequence. It is based on the current repository source: `AureonPlayerProtectionReserve` is a locked shell; `AureonSegmentBase` has no outbound transfer method; `AureonToken` blocks transfers into protected segments unless the sender is the Treasury Vault; and the current Vault exposes owner-only, timelocked segment releases rather than a game-settlement route.

It does not authorize deployment, token movement, player wagering, or production withdrawals.

## 1. Current source constraint — why a new atomic route is required

The existing contracts cannot currently fund a player claim:

- Player Protection has no liability storage or claim function.
- Game Treasury has no production settlement function.
- The token rejects a direct Game Treasury → Player Protection transfer.
- The Vault's existing `requestTransfer` / `executeRequest` path is owner-operated and delayed; it is not suitable for per-round atomic settlement.
- A backend balance update or event alone cannot establish an on-chain funded entitlement.

Therefore, do not bolt a payout method onto the reserve in isolation. The Game Treasury, Vault and Player Protection interfaces must be designed as one atomic settlement path.

## 2. Proposed atomic funding call boundary

Proposed call sequence, all within one EVM transaction:

1. An authorized Game Treasury settlement entrypoint verifies a finalized, non-disputed round and derives the claim ID, player reference, bound wallet, amount and immutable rules version from on-chain state.
2. Game Treasury grants the Vault an exact, transaction-scoped allowance for the payable amount (or uses an equivalently reviewed exact-pull mechanism).
3. Game Treasury calls a dedicated Vault settlement function. This is a new, narrowly scoped route; it is not the existing owner timelock.
4. Vault verifies that the caller is the fixed Game Treasury segment, the amount is nonzero and within the finalized round obligation, and the claim ID has not been processed.
5. Vault pulls the exact amount from Game Treasury and forwards the exact amount to the fixed Player Protection segment. It checks exact balance deltas and does not accept a caller-selected recipient.
6. Vault calls Player Protection's restricted funding-record function with the same immutable claim ID, player reference, bound wallet, round ID, rules version and amount.
7. Game Treasury marks the round obligation funded only after the reserve confirms the liability record. This state update is in the same transaction.
8. Game Treasury clears any temporary allowance. Any failure at any step reverts the entire transaction, including token transfers and ledger updates.

The implementation must prove the exact token balance deltas at each boundary. It must also prove that the source Game Treasury obligation decreases by exactly the amount that becomes the Player Protection liability. No intermediate successful transaction may leave the round marked funded without a matching liability.

### Proposed interface shape (names are illustrative, not committed ABI)

```solidity
interface IAureonPlayerProtectionFunding {
    function recordFundedClaim(
        bytes32 claimId,
        bytes32 playerRef,
        address boundWallet,
        uint256 amount,
        bytes32 roundId,
        bytes32 rulesVersion
    ) external;
}

interface IAureonVaultSettlement {
    function fundPlayerClaim(
        bytes32 claimId,
        bytes32 playerRef,
        address boundWallet,
        uint256 amount,
        bytes32 roundId,
        bytes32 rulesVersion
    ) external;
}

interface IAureonPlayerClaim {
    function claim(bytes32 claimId) external;
    function claimOf(bytes32 claimId) external view returns (
        bytes32 playerRef,
        address boundWallet,
        uint256 grossFunded,
        uint256 paid,
        bool claimed
    );
}
```

Only the fixed Game Treasury may call the dedicated Vault settlement route. Only the Vault may call `recordFundedClaim`. The claim function takes only a claim ID: no amount and no recipient are caller inputs. The initial direct-claim model requires `msg.sender == boundWallet`. A relayer is a later, separate design requiring scoped signatures and replay protection.

The actual ABI, allowance strategy, and call ordering must be reviewed against the complete implementation before code is written.

### Vault budget and source-accounting constraint

The proposed Game Treasury → Vault → Player Protection route must not accidentally treat a returned Game Treasury obligation as a second fresh Vault allocation. The current Vault's `segmentBudget`, `segmentReleased` and `segmentPending` counters describe owner-approved releases from the original Vault reserve. A settlement-forwarding route is a different flow and needs separately named cumulative counters/events (for example, `gameSettlementReceived` and `gameSettlementForwarded`) or an equivalently auditable model.

Required rules:
- The source Game Treasury obligation is reduced exactly once by the funded amount.
- The Vault's temporary transit balance returns to its pre-call balance after forwarding.
- Player Protection's actual token balance rises by exactly the claim amount.
- The route cannot consume or inflate the original Player Protection segment budget, and cannot be counted as a second allocation from the Vault's 99.9m AUC reserve.
- The route cannot bypass the Game Treasury's available-liquidity formula or transfer principal/refund liabilities as winnings.
- Events and invariant tests must distinguish original Vault allocation from recycled game settlement funds.

This budget treatment is a mandatory design review item before implementation; the names above are illustrative, not a selected storage layout.

## 3. Player Protection storage model

Minimum per-claim record:

| Field | Purpose |
|---|---|
| claimId | Unique, one-time funding and claim key |
| playerRef | Immutable opaque player identity reference; do not store email or personal data |
| boundWallet | Exact payout destination frozen at funding |
| roundId | Source round reference |
| rulesVersion | Immutable game/paytable version used to derive the payable amount |
| grossFunded | Full funded entitlement, before any unresolved withdrawal fee |
| paid | Amount successfully transferred; for the initial all-at-once model this is either 0 or grossFunded |
| claimed | Terminal replay guard |

Aggregate values:

- `totalUnpaidLiability`: sum of `grossFunded - paid` across all claims.
- `totalClaimed`: cumulative successfully paid amount; monotonic.
- `totalFunded`: cumulative exact amount received and recorded.
- `pendingReallocation`: funds committed to leave the reserve but not yet moved; initially zero if no reallocation function exists.
- `solvencyBuffer`: not implementable until its value and change authority are frozen.

The reserve balance is always read from the token contract. Do not treat a database mirror or cached frontend balance as the source of truth.

## 4. Proposed claim behavior

Initial design should be synchronous and all-at-once:

- `claim(claimId)` looks up the record.
- Revert if the record is unknown, already claimed, zero-funded, or caller is not the bound wallet.
- Set `claimed = true`, set `paid = grossFunded`, decrement `totalUnpaidLiability`, and increment `totalClaimed` before the token interaction.
- Transfer exactly `grossFunded` to `boundWallet` using checked SafeERC20 behavior.
- Verify exact reserve decrease and exact recipient increase.
- Emit a claim event with claim ID, player reference, wallet and amount.
- If transfer or balance-delta validation fails, the entire transaction reverts and the claim remains unclaimed.

Do not add partial claims, owner-directed payouts, arbitrary recipients, owner sweep, or an asynchronous pending queue in the first implementation. If a later gas-sponsored relayer is needed, specify EIP-712 domain separation, chain ID, reserve address, claim ID, wallet, amount, nonce, deadline, signature validation and relayer retry semantics in a separate review.

## 5. Pause and emergency boundary

The current shared segment base has no pause mechanism. Do not add a generic owner pause without deciding its exact scope.

At minimum, distinguish:
- stopping creation of new rounds;
- stopping new settlement funding while a disputed round is investigated;
- allowing already-funded ordinary player claims to continue.

The preferred operational property is that pausing new rounds does not disable claims for already-funded liabilities. If any emergency mode blocks claims, define the trigger, authority, maximum duration, public event, recovery path and test proving liabilities remain intact. The Vault's 10-minute emergency release is only a Game-segment funding route; it is not a player withdrawal or reserve bypass.

## 6. Required test plan

### Funding authorization and atomicity
- Only fixed Game Treasury can call Vault's player-funding route.
- Only Vault can record a funded liability.
- Unknown, open, cancelled, disputed, stale-version or non-finalized rounds cannot fund claims.
- Claim ID, round ID, player reference, wallet, token and rules version must match the source settlement record.
- Duplicate claim ID is rejected across all rounds.
- Zero amount and amount above the finalized payable obligation are rejected.
- Exact Game Treasury decrease, Vault pull/forward deltas and Player Protection increase are checked.
- Inject failure at each external call; all token and storage changes roll back.
- A round cannot be marked funded unless its exact liability exists in Player Protection.
- A liability cannot be recorded unless the exact corresponding AUC arrived.

### Claim authorization and transfer
- Unknown claim ID, zero liability, wrong wallet and duplicate claim revert.
- No function accepts a recipient or amount from the claim caller.
- Successful claim transfers exactly the funded amount once.
- False-return, reverting, callback-capable, fee-on-transfer and rebasing mock tokens fail safely; production token assumptions are explicit.
- Reentrancy attempt cannot claim twice or corrupt aggregate totals.
- Failed transfer restores claimed flag, paid amount and aggregate liability through transaction rollback.
- Two independent claims can execute in either order without spending the same funds.
- Fuzz claim ordering and amounts while preserving aggregate liability equality and solvency.

### Accounting and solvency
- `totalUnpaidLiability == sum(grossFunded - paid)`.
- `totalClaimed` and `totalFunded` never decrease.
- Every claim is funded once and paid at most once.
- Direct donations increase reserve balance but do not create a liability.
- Reserve cannot reallocate below liabilities + pending claims + pending reallocation + buffer.
- No rounding or decimal conversion occurs in the on-chain gross claim amount; AUC uses integer base units.
- Test zero, one-base-unit, maximum integer-safe and high-volume boundaries.

### Operational and integration
- Verify player wallet binding cannot be changed by backend profile edits.
- Test chain reorganization / settlement retry using canonical on-chain state; timeout alone is not failure proof.
- Test pause scopes and recovery.
- Test event indexing and backend reconciliation from canonical logs and storage.
- Run full Hardhat suite and deployment rehearsal on Sepolia with test assets only.
- Independent security review before any real-value deployment.

## 7. Fee and custody hold points

Do not encode the previously discussed 1% withdrawal/network fee until the following are frozen:
- whether it is paid on top, deducted from gross, or sponsored;
- whether it is actual network-cost reimbursement or a protocol fee;
- rounding, minimum, dust and destination;
- whether claim liability is gross or net.

The initial claim record should preserve the full gross funded amount. Any separately approved fee must be separately named and accounted for; do not silently reduce the player's liability.

Stake principal, void refunds and deposits are not winnings claims. They require a separate custody/refund ledger and cannot be mixed into `totalUnpaidLiability` without explicit liability types and reconciled accounting.

## 8. Implementation order and hard stops

1. Freeze stake custody, principal/refund route and liability separation.
2. Freeze game result authorization, randomness proof and finality.
3. Freeze exact paytable version and maximum player outflow.
4. Freeze allocation arithmetic and fee policy.
5. Implement the narrow atomic Game Treasury → Vault → Player Protection funding route.
6. Implement Player Protection liability storage and direct bound-wallet claim.
7. Add failure-injection, invariant, fuzz, replay and reentrancy tests.
8. Run the full test suite and Sepolia rehearsal.
9. Obtain independent security review and remediate findings.

Hard stop if any of these are missing: immutable player wallet binding, exact payable proof, exact token balance deltas, atomic rollback, unique claim IDs, solvency accounting, or tested claim replay protection.

## 9. Verified current status

The Player Protection contract now records gross funded liabilities only from its one-time configured Vault, checks aggregate reserve balance against all unpaid claims, and allows a one-time full claim only to the wallet frozen in that claim. It has no owner sweep, arbitrary recipient, partial payout, fee deduction or owner override. Claim state is updated before the token call under a reentrancy guard, and exact reserve/recipient balance deltas are checked. Unit tests cover Vault-only funding, collateralization, duplicate IDs, bound-wallet claims, replay and independent claim ordering. However, the actual Vault → Player Protection atomic settlement-forwarding route and Game Treasury obligation-clearing integration are NOT implemented. Therefore no normal production claim can yet be funded through the system. Stake principal/refunds, randomness proof verification, withdrawal fee policy and final 7%/93% arithmetic remain unresolved. No AUC token is deployed or minted. This is not production authorization, an audit, or permission to move funds.

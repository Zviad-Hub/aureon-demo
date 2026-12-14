# AUREON — Game Treasury / Vault Integration Compatibility Review

Status: **SOURCE REVIEW COMPLETE; IMPLEMENTATION NOT STARTED**

Reviewed branch: `token/auc-sepolia-foundation`  
Reviewed base commit: `b3909425c7eaa4b069efcca9368f480945c9a3ea`

This review maps the current Solidity contracts to the proposed atomic Game Treasury → Vault → Player Protection funding route. It is not an audit and does not enable AUC wagering or payouts.

## 1. Current code facts

### AUC token

- The token is fixed-supply and has no owner, mint, tax, pause or upgrade function.
- A transfer **to** any registered segment recipient is allowed only when `from == treasuryVault`.
- Game Treasury → Vault is not blocked because the Vault is not a segment recipient.
- Vault → Player Protection is allowed because the Vault is the sender.
- Game Treasury → Player Protection is blocked, including allowance-based `transferFrom`, because Game Treasury is not the Vault.

### Treasury Vault

- The Vault has fixed segment addresses and a one-time AUC token binding.
- Initial segment releases use one-time budgets, `pendingReserved`, `segmentPending` and `segmentReleased`.
- `requestTransfer` is owner-only and timelocked; `executeRequest` sends only to the fixed segment.
- The Vault currently has no Game Treasury settlement callback, no Player Protection liability callback and no specialized atomic funding entrypoint.
- The Vault's current `nonReentrant` guard protects `executeRequest`, but there is no separate funding-in-progress state or funding lock on owner budget operations.

### Game Treasury and Player Protection

- Game Treasury is a locked-balance shell with no round state, exposure ledger or settlement release method.
- Player Protection is a locked-balance shell with no liability ledger, claim state or funded-liability callback.
- The shared segment base intentionally has no general outbound transfer method. Any future Game Treasury release must therefore be narrowly purpose-built, not a generic owner transfer or sweep.

## 2. Compatibility conclusion

The existing AUC transfer guard supports the proposed route:

1. Game Treasury sends the exact finalized payable amount to the fixed Vault.
2. The Vault sends that same amount to the fixed Player Protection contract.
3. Player Protection records the matching liability for the wallet frozen in the Game Treasury round.

The route must be one EVM transaction. A direct Game Treasury → Player Protection transfer is incompatible with the token's protection rule and must remain disabled.

The Vault transit balance must return to its exact pre-call value. Transit AUC is not Vault surplus, a new segment budget, or a new `segmentReleased` amount.

## 3. Required future Vault entrypoint behavior

A narrowly scoped candidate entrypoint is:

`fundFinalizedPlayerLiability(bytes32 settlementId)`

The caller supplies only the settlement ID. The caller must not supply an amount, recipient, token, source or destination.

Before external calls, the Vault must:
- reject when paused or when token/segment wiring is incomplete;
- verify the fixed Game Treasury and Player Protection addresses and reciprocal token/Vault wiring;
- reject nested funding and acquire a dedicated funding lock;
- snapshot AUC balances of Game Treasury, Vault and Player Protection.

The Vault then calls only its fixed Game Treasury's finalized-settlement release method. It must verify the returned settlement ID, frozen wallet, amount and policy/version fields against the canonical settlement record. It must verify:
- Game Treasury balance decreases by exactly the authorized amount;
- Vault balance increases by exactly the same amount;
- Player Protection balance increases by exactly the same amount after the second transfer;
- Vault's final balance equals its exact pre-call balance.

Only then may the Vault call Player Protection's fixed-Vault-only liability-recording method. Any failed call, mismatch, replay or balance delta must revert the entire transaction, including the Game Treasury state change.

This path must not:
- increment `segmentReleased`, `segmentPending` or consume an initial segment budget;
- create or consume an owner timelock request;
- permit arbitrary token/recipient/source/destination parameters;
- bypass the Vault pause;
- permit a callback to start another funding operation.

The exact order of the Player Protection callback and balance verification must be implemented so that a liability can never be recorded without the exact AUC having arrived. Because EVM reverts are atomic, a callback failure must also roll back the earlier Game Treasury transfer and state update.

## 4. Required regression and adversarial tests

### Token and routing
- Game Treasury → fixed Vault succeeds for an authorized finalized settlement.
- Game Treasury → Player Protection remains blocked.
- Player wallet or arbitrary EOA cannot use the funding path.
- Vault can fund only its constructor-fixed Game Treasury and Player Protection addresses.
- A different token or miswired segment fails closed.

### Exact balance accounting
- Source Game Treasury decrease must equal amount exactly.
- Vault intermediate increase must equal amount exactly.
- Player Protection increase must equal amount exactly.
- Vault final balance must equal its pre-call balance exactly.
- Fee-on-transfer, rebasing or malicious token behavior must fail closed; the deployed fixed AUC token is the expected asset.

### State and reentrancy
- A duplicate settlement ID cannot transfer or record a liability twice.
- A callback with a wrong ID, wallet, amount or policy version reverts all state and balances.
- Player Protection callback failure reverts the Game Treasury release.
- Reentrant funding attempts fail.
- Owner budget request/execute operations cannot interleave with the funding critical section.
- Paused Vault rejects new funding, while already-funded Player Protection claims are not routed through or disabled by the Vault.

### Existing budget regression
- Ordinary 48-hour and emergency 10-minute initial segment release rules remain unchanged.
- Initial segment budgets and their one-time configuration remain unchanged.
- Transit funding does not alter `pendingReserved`, `segmentPending` or `segmentReleased`.
- The existing mixed request/cancel/execute invariants still hold after the new funding path is introduced.

## 5. Implementation order and blockers

1. Implement and test Game Treasury round/exposure accounting without outbound transfers.
2. Freeze the stake custody, proof/finality, paytable/max-outflow, authorization, buffer and void/refund decisions.
3. Implement the Game Treasury finalized-obligation release callback with no caller-selected amount or wallet.
4. Implement the Vault's fixed atomic handoff and exact balance-delta checks.
5. Implement Player Protection's unique funded-liability ledger.
6. Add all regression, rollback, replay, concurrency, reentrancy and invariant tests; run the full Hardhat suite and CI.
7. Obtain independent review before any deployment or live-value use.

## 6. Explicit current boundary

No Solidity file was changed by this review. No new payout function exists. No tests were run for this review. No workflow was triggered. No contract was deployed and no token was transferred. The live game remains DEMO_AUC-only.

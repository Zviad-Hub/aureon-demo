# AUREON AUC — Fixed-Supply Deployment Sequence and Preflight

Status: **OFFLINE DEPLOYMENT RUNBOOK — NOT AN AUTHORIZATION TO DEPLOY**

This runbook documents the only currently compatible deployment order for the fixed-supply token and locked Treasury foundation. It does not make the contracts production-ready. The segment contracts still have no payout/release functions, and the Game Treasury and Player Protection shells do not implement round settlement or player claims.

## 1. Deployment topology

The current constructor dependencies require this order:

1. Deploy `AureonGameTreasury(initialOwner)`.
2. Deploy `AureonPlayerProtectionReserve(initialOwner)`.
3. Deploy `AureonJackpotTreasury(initialOwner)`.
4. Deploy `AureonCompanyTreasury(initialOwner)`.
5. Deploy `AureonTreasuryVault(initialOwner, game, playerProtection, jackpot, company)`.
6. Deploy `AureonToken(personalWallet, vault)`.

Why this order is mandatory:
- The Vault constructor requires all four segment addresses to contain contract bytecode.
- The token constructor requires a deployed Vault and reads all four fixed segment recipients from it.
- The token constructor mints the complete 100,000,000 AUC supply exactly once: 100,000 AUC to `personalWallet` and 99,900,000 AUC to the Vault.
- The Vault must not be substituted with an externally owned account; the token explicitly rejects a Vault address without contract code.

The owner address and personal allocation address are separate constructor inputs/concepts. They may be the same only if deliberately chosen and independently verified; this runbook does not assume that they are identical.

## 2. One-time wiring sequence

After all six contracts are deployed, execute the following owner transactions in order:

1. Call `AureonTreasuryVault.configureToken(token)`.
2. For each of the four segment contracts, call `configureVault(vault)`.
3. For each of the four segment contracts, call `configureToken(token)`.
4. Read back and verify each segment's `expectedSegment()`, `vault()`, `token()`, `vaultConfigured()` and `tokenConfigured()`.
5. Read back and verify the Vault's four `segmentRecipient(0..3)` values and `token()` / `tokenConfigured()`.
6. For the initial deployment, **do not call `configureSegmentBudgets`**. Verify that `segmentBudgetsConfigured()` remains false and all four segment balances remain zero. Budget setup is a separate future decision.

If budgets are configured in a future, separately approved operation, the Vault checks that every fixed recipient reports the correct segment index and reciprocal Vault/token wiring. The sum cannot exceed the Vault's actual AUC balance. For the initial deployment, all 99,900,000 AUC remains in the Vault and all four segment budgets remain unconfigured.

## 3. Mandatory post-deployment assertions

Verify directly against canonical chain state, not a frontend display:

- Chain ID is the intended test network (Sepolia for the first test deployment).
- All six contract addresses have deployed runtime bytecode.
- Every contract owner is the intended owner address; no unexpected owner or signer exists.
- Token metadata is exactly `AUREON` / `AUC`.
- `totalSupply() == 100000000 * 10^18`.
- `balanceOf(personalWallet) == 100000 * 10^18`.
- `balanceOf(vault) == 99900000 * 10^18` before any permitted Vault release.
- `treasuryVault()` equals the deployed Vault address.
- All four token-protected segment addresses match the Vault's fixed recipients.
- A direct transfer into any protected segment from a non-Vault address reverts.
- Vault token wiring and all four segment token/Vault wiring flags are true.
- No segment has an outbound payout/release function in this foundation.
- No unexpected mint, owner transfer, proxy, upgrade, pause, fee or arbitrary rescue path exists.
- Verified deployment transaction hashes, block numbers, block hashes, compiler version, optimizer settings, source commit and constructor arguments are archived.

The initial 99,900,000 AUC Vault balance is not a promise that all of it is immediately spendable. Segment budgets, time locks and the absence of segment payout logic remain controlling.

## 4. Budget configuration caution

The currently agreed allocation is 100,000 AUC to the founder's newly confirmed secure personal wallet and 99,900,000 AUC to the Vault at mint. The founder wallet is being changed and has not yet been reconfirmed; do not reuse the previous personal wallet or the shared demo treasury. This does **not** define a split of the Vault reserve among GAME, PLAYER_PROTECTION, JACKPOT and COMPANY. Keep all four budgets unconfigured; do not invent a split or configure budgets merely to complete a checklist.

The current emergency Vault route is restricted to the GAME segment, has a 10-minute delay and a 1,000,000 AUC per-request cap. It is not a player withdrawal mechanism and cannot bypass the segment's missing payout logic.

## 5. Hard stop conditions

Do not deploy or configure real-value contracts if any of the following is true:

- Any constructor address, chain ID, bytecode, owner or segment index is unverified.
- The new, securely selected personal allocation recipient has not been confirmed independently.
- The Vault or any segment wiring check fails.
- The fixed-supply and direct-transfer invariants do not pass on the exact candidate commit.
- A proposed segment budget has not been independently reconciled to the approved economic policy.
- Stake custody, principal/refund treatment, randomness/finality, game math, fee bases, player-liability funding or claim execution remain unresolved for any intended live wagering feature.
- Independent security review has not been completed for the exact source commit and compiler configuration.

## 6. What this deployment would and would not achieve

A successful deployment of this foundation would create the fixed-supply AUC token and distribute the initial balances to the specified personal wallet and Vault. It would **not** create a working wagering system, accept player stakes, calculate authoritative wins, fund player liabilities, pay jackpots, or enable automatic player withdrawals. Those features remain disabled until separately implemented, tested and reviewed.

No deployment, wallet signature, token mint transaction, token transfer, Vault budget configuration or Mainnet action is performed or authorized by this document.

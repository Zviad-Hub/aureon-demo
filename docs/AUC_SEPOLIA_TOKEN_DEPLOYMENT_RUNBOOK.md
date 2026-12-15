# AUC Sepolia Token Deployment Runbook

Status: PRE-DEPLOYMENT ONLY. This document is not authorization to deploy, mint, transfer, or configure live funds.

## 1. Fixed token parameters

- Network for the first public deployment: Ethereum Sepolia (chain ID 11155111).
- Name / symbol: AUREON / AUC.
- Decimals: 18.
- Fixed total supply: 100,000,000 AUC.
- Personal allocation: 100,000 AUC to the explicitly approved personal wallet.
- Treasury reserve: 99,900,000 AUC to the AureonTreasuryVault contract.
- The token has no public mint, owner, pause, tax, or upgrade function. Supply is minted once in the constructor.
- Do not reuse the existing demo treasury address as the future AUC treasury.

## 2. Governance gate — unresolved before deployment

The owner supplied to the Vault and each segment contract controls their configuration and any future owner-gated operations. Do not silently substitute the founder EOA for a governance contract.

Before deployment, explicitly choose and verify the owner address:
- Preferred production posture: a reviewed multisig/Safe contract, with signer threshold and recovery process agreed by the owner.
- The founder's personal allocation wallet remains a separate recipient and does not need to be the contract owner.
- If a Safe is selected, deploy and verify it first. Record its address, chain, signer set, threshold, and recovery procedure.
- Do not deploy with an EOA owner merely because it is convenient for the test script.

## 3. Deployment topology and order

The current topology is six contracts. The four segment contracts must exist before the Vault, and the Vault must exist before the token:

1. AureonGameTreasury(owner)
2. AureonPlayerProtectionReserve(owner)
3. AureonJackpotTreasury(owner)
4. AureonCompanyTreasury(owner)
5. AureonTreasuryVault(owner, game, playerProtection, jackpot, company)
6. AureonToken(personalAllocationWallet, vault)

After deployment, perform one-time reciprocal wiring, using the approved owner:
1. Vault.configureToken(token)
2. On each of the four segments: configureVault(vault), then configureToken(token).

The token constructor checks that the Vault is deployed and exposes four distinct, deployed segment recipients. It records those four recipients and blocks direct ERC-20 transfers to them from ordinary wallets; segment funding is intended to flow through the Vault.

## 4. Initial locked-reserve posture

For the initial token foundation deployment:
- Do NOT call configureSegmentBudgets.
- Do NOT create release requests.
- Do NOT transfer reserve tokens to segment contracts.
- Do NOT configure stake ingress or enable player deposits/withdrawals.
- The expected initial state is: Vault holds exactly 99,900,000 AUC; personal wallet holds exactly 100,000 AUC; all four segment balances are zero; segment budgets are unconfigured; pending Vault reservations are zero.

The segment contracts currently have no outbound release/claim functions. Funds moved into a segment would not be operationally withdrawable under this foundation. Keep the reserve in the Vault until separately reviewed release, player-claim, jackpot, and company accounting paths exist.

## 5. Required preflight and read-only verification

Before any signing:
- Review and audit the exact source commit and compiler/dependency lock state.
- Confirm the deployment network is Sepolia (11155111), not mainnet.
- Verify the governance owner address and personal allocation recipient independently.
- Verify the four segment addresses and their expected slot identities.
- Simulate the full six-contract topology and reciprocal wiring.
- Confirm the exact constructor arguments and expected deployment order.
- Estimate gas and ensure the deployer has only the required Sepolia test ETH.
- Use scripts/verify-sepolia.js after deployment with public addresses only; it is read-only and must be run without segment budget environment variables for the locked-reserve baseline.

## 6. Explicitly out of scope for this deployment

A token deployment does not make the game or real payouts production-ready. Separate work and review are still required for:
- audited multisig ownership and operational recovery;
- finalized game controller/adapter wiring and exposure limits;
- player-protection claim release and exact-base-unit withdrawals;
- deposit/top-up accounting and its 7% allocation semantics;
- jackpot eligibility, verification, funding, and payout;
- company revenue accounting and controlled withdrawals;
- relayer/signer security, idempotency, reorg handling, monitoring, and incident response;
- legal, regulatory, tax, and market/liquidity review.

The 7%/93% game settlement split implemented in the current Vault code is not a substitute for a separate incoming deposit/top-up contract path. The separate 1% withdrawal fee is also not implemented in these AUC contracts.

## 7. Approval boundary

No Sepolia deployment, contract configuration transaction, mint transaction, budget configuration, mainnet deployment, liquidity action, or real-value transfer may be initiated without the owner's explicit informed approval of the exact network, contract set, owner, recipient, constructor arguments, and transaction plan. Never request or store seed phrases or private keys in chat, source code, CI variables, or deployment manifests.

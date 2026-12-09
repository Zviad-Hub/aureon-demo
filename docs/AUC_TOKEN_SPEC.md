# AUREON (AUC) — Token Technical Specification

Status: **DRAFT — NOT DEPLOYED — NOT AN OFFER**

## Identity
- Project: AUREON
- Token name: Aureon Coin
- Proposed symbol: AUC
- Proposed standard: ERC-20 compatible EVM token
- Decimals: 18 (standard ERC-20)
- Production network: undecided; Base and Polygon are candidates, not commitments.
- Contract address: none. No real AUC token currently exists.

## Asset separation (mandatory)
1. `DEMO_AUC` is the existing, centralized, non-transferable game/demo accounting unit.
2. `AUC` is a future blockchain asset, only after an independently approved deployment.
3. A demo balance is not a claim on real AUC, money, or a future token allocation.
4. No automatic conversion, swap, airdrop, redemption, or migration from DEMO_AUC to AUC is promised.
5. Future migration, if any, requires a separately published eligibility policy, snapshot, approval and audit.

## Contract design principles
- Fixed maximum supply set at deployment; no unrestricted mint function.
- No hidden tax, blacklist, pause, upgrade, or confiscation feature by default.
- No owner-only ability to change balances.
- Any later governance or emergency controls require explicit public specification and independent review.
- Deploy only after tokenomics, jurisdictional review, tests and independent audit.

## Open decisions — must be approved before production
- Total supply and allocation.
- Vesting and unlock schedules.
- Chain and canonical contract address.
- Whether burning is supported.
- Governance and treasury control model.
- Utility, transfer restrictions (if any), and market/liquidity policy.
- Legal classification and jurisdictions served.

## Non-goals
This draft does not create a token, guarantee value, promise exchange listings, or authorize deposits, investment, staking returns, cash-out, or real-money gaming.

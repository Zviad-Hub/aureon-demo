# AUREON (AUC) — Token Technical Specification

Status: **DRAFT — NOT DEPLOYED — NOT AN OFFER**

## Identity
- Project: AUREON
- Token name: Aureon Coin
- Proposed symbol: AUC
- Proposed standard: ERC-20 compatible EVM token
- Decimals: 18 (standard ERC-20)
- Production network: undecided; Base and Polygon remain candidates, not commitments.
- Contract address: none. No real AUC token currently exists.

## Working supply model
These are the current working figures to be reviewed before deployment:
- Maximum supply (hard cap): **100,000,000 AUC**.
- Initial supply at deployment: **100,000 AUC**.
- Initial circulating supply: intended to be zero until the treasury distributes tokens; the initial 100,000 AUC is assigned to a dedicated AUC treasury address.
- Remaining potential issuance: **99,900,000 AUC**, not created at deployment.
- The contract must enforce the 100,000,000 AUC cap on-chain. It must be impossible for total supply to exceed that cap.

The future AUC treasury must be a dedicated, secured multisig address. Do not assume that the existing Sepolia demo treasury address is the production AUC treasury. The production treasury address and network are still TBD.

## Controlled issuance and governance
The intended design is staged issuance, not an unrestricted mint:
1. Initial deployment mints exactly 100,000 AUC to the designated AUC treasury.
2. Any later minting is possible only through an explicitly authorized, multisig-controlled governance process.
3. Every mint is bounded by the immutable 100,000,000 AUC cap and emits the standard ERC-20 Transfer event.
4. No individual operator EOA, frontend, backend service, or game server may mint tokens.
5. Mint authority, multisig signers, transaction policy, public release schedule and revocation/emergency procedure must be documented before deployment.
6. If governance authority is permanently renounced, no further minting is possible. This consequence must be clearly understood before any renunciation.

The current Solidity template has no mint function. It is intentionally not yet the final implementation for staged issuance. The production candidate must be updated to implement the controlled governance model and tested for cap enforcement, authorization, and role/ownership transitions before any deployment.

## Asset separation (mandatory)
1. `DEMO_AUC` is the existing, centralized, non-transferable game/demo accounting unit.
2. `AUC` is a future blockchain asset, only after an independently approved deployment.
3. A demo balance is not a claim on real AUC, money, or a future token allocation.
4. No automatic conversion, swap, airdrop, redemption, or migration from DEMO_AUC to AUC is promised.
5. Future migration, if any, requires a separately published eligibility policy, snapshot, approval and audit.

## Contract design principles
- Immutable hard cap of 100,000,000 AUC.
- Initial mint fixed at 100,000 AUC to the dedicated treasury at deployment.
- Any later issuance must be governed by a secured multisig-controlled authorization mechanism.
- No unrestricted minting or discretionary single-person mint authority.
- No hidden tax, blacklist, pause, confiscation, or upgrade feature by default.
- No owner-only ability to arbitrarily change balances.
- Any later governance or emergency controls require explicit public specification and independent review.
- Deploy only after tokenomics, jurisdictional review, tests and independent audit.

## Open decisions — must be approved before production
- Final supply and allocation policy.
- Treasury multisig provider, signers, threshold and address.
- Mint governance implementation and any timelock.
- Vesting and unlock schedules.
- Chain and canonical contract address.
- Whether burning is supported.
- Utility, transfer restrictions (if any), and market/liquidity policy.
- Legal classification and jurisdictions served.

## Non-goals
This draft does not create a token, guarantee value, promise exchange listings, or authorize deposits, investment, staking returns, cash-out, or real-money gaming.

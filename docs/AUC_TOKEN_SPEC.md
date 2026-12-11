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
- The contract enforces the 100,000,000 AUC cap on-chain; total supply cannot exceed it.

The future AUC treasury must be a dedicated, secured multisig address. Do not assume that the existing Sepolia demo treasury address is the production AUC treasury. The production treasury address and network are still TBD.

## Controlled issuance and governance
The current candidate contract implements staged issuance:
1. Initial deployment mints exactly 100,000 AUC to the designated AUC treasury.
2. Later minting is restricted to the contract owner through OpenZeppelin `Ownable2Step`.
3. Before production deployment, the owner address must be a vetted multisig, not an individual operator EOA.
4. Ownership changes use a two-step acceptance process.
5. Every mint is bounded by the immutable 100,000,000 AUC cap and emits the standard ERC-20 Transfer event.
6. No frontend, backend service, or game server receives mint authority.
7. Multisig signers, threshold, transaction policy, public release schedule and emergency procedure must be documented before deployment.
8. If ownership is permanently renounced, no further minting is possible. This consequence must be clearly understood before any renunciation.

The Solidity implementation is a candidate only. It has not been independently audited and must not be deployed to production before code review, comprehensive testing, multisig setup and legal review.

## Asset separation (mandatory)
1. `DEMO_AUC` is the existing, centralized, non-transferable game/demo accounting unit.
2. `AUC` is a future blockchain asset, only after an independently approved deployment.
3. A demo balance is not a claim on real AUC, money, or a future token allocation.
4. No automatic conversion, swap, airdrop, redemption, or migration from DEMO_AUC to AUC is promised.
5. Future migration, if any, requires a separately published eligibility policy, snapshot, approval and audit.

## Contract design principles
- Immutable hard cap of 100,000,000 AUC.
- Initial mint fixed at 100,000 AUC to the dedicated treasury at deployment.
- Later minting only by the contract owner, which must be a vetted multisig in production.
- Two-step ownership transfer; no unrestricted minting.
- No hidden tax, blacklist, pause, confiscation, or upgrade feature.
- No function to arbitrarily alter existing balances.
- Deploy only after tokenomics, jurisdictional review, tests and independent audit.

## Open decisions — must be approved before production
- Final allocation policy and vesting schedules.
- Treasury multisig provider, signers, threshold and address.
- Governance timelock policy (if any).
- Chain and canonical contract address.
- Whether burning is supported.
- Utility, transfer restrictions (if any), and market/liquidity policy.
- Legal classification and jurisdictions served.

## Non-goals
This draft does not create a token, guarantee value, promise exchange listings, or authorize deposits, investment, staking returns, cash-out, or real-money gaming.

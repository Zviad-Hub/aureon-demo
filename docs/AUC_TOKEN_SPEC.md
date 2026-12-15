# AUREON (AUC) — Token Technical Specification

Status: **DRAFT — NOT DEPLOYED — NOT AN OFFER**

## Identity
- Project: AUREON
- Token name: Aureon Coin
- Proposed symbol: AUC
- Proposed standard: ERC-20 compatible EVM token
- Decimals: 18 (standard ERC-20)
- Recommended production network: **Base (Ethereum Layer 2)**, subject to final security, legal and operational approval.
- Proposed initial market: **AUC/WETH on Uniswap**, subject to liquidity and launch readiness.
- Contract address: none. No real AUC token currently exists.

## Why Base is the recommended first network
Base is an Ethereum Layer 2 network: it is part of the Ethereum ecosystem, while transactions are generally less expensive than Ethereum mainnet. That makes it a more practical starting point for a game-linked token where users may need to make frequent transactions. Uniswap documents liquidity provisioning on Base.

This is a recommendation, not a deployment decision. Ethereum mainnet remains technically possible, but its higher transaction costs may make small player transactions less practical. Base also has its own bridge, sequencer and L2-specific operational risks; those must be assessed before launch.

## Proposed Uniswap market model
- Target pair: **AUC/WETH on Base**. WETH is the wrapped form of ETH on Base; users can trade AUC against the ETH asset through this market.
- Uniswap is a decentralized exchange protocol, not a guaranteed buyer or a guaranteed price.
- A pool becomes useful only after both AUC and WETH are deposited as liquidity.
- The initial pool ratio establishes the starting market price. It does not establish a guaranteed or redeemable value.
- The amount of WETH available in the pool limits how much AUC can be sold for ETH without materially moving the price.
- Liquidity-provider positions can suffer impermanent loss and price-range risks, especially in concentrated-liquidity pools.
- The pool version, fee tier, starting price, liquidity amount, liquidity custody/lock policy and ongoing monitoring must be chosen only after independent modelling and review.
- Do not use player deposits or funds owed to players as liquidity. Liquidity must come from a separately approved treasury budget.
- Do not advertise AUC as redeemable for a fixed ETH amount. No guaranteed floor price, buyback or redemption is approved.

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
- Final network selection and canonical contract address.
- Whether burning is supported.
- Utility, transfer restrictions (if any), and market/liquidity policy.
- Uniswap pool version, fee tier, initial price, liquidity budget and custody/lock policy.
- Legal classification and jurisdictions served.

## Non-goals
This draft does not create a token, guarantee value, promise exchange listings, or authorize deposits, investment, staking returns, cash-out, or real-money gaming.

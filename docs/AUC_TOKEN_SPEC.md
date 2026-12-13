# AUREON (AUC) — Token Technical Specification

Status: **FOUNDER-DIRECTED TESTNET DESIGN — NOT DEPLOYED — NOT AUDITED**

## Identity
- Project / token name: **AUREON**
- Symbol: **AUC**
- Standard: ERC-20 compatible EVM token
- Decimals: 18
- Initial test network: Ethereum Sepolia only
- Mainnet: not authorized
- Contract address: none; no AUC contract has been deployed.

## Founder-approved supply direction (13 December 2026)
- Fixed one-time total supply: **100,000,000 AUC**.
- Personal allocation: **100,000 AUC** to the founder's confirmed OKX EVM address, subject to verifying the active account and Sepolia network at signing time.
- Treasury allocation: **99,900,000 AUC** to the AUREON Treasury Vault contract.
- No additional mint function.
- The Vault must be deployed before the token. The token constructor receives the personal wallet and Vault addresses, mints the two allocations, and the Vault is then configured with the token address once.
- The token constructor rejects a treasury recipient without deployed contract bytecode, reads and freezes the Vault's four registered segment destinations, and rejects zero, duplicate, non-contract or invalid recipients. The token blocks transfers to those four segment addresses unless the Vault itself is the sender, preventing direct AUC transfers from bypassing Vault delays and budgets. These checks do not by themselves prove the recipient is the intended Vault; the deployment runbook's address and wiring checks remain mandatory.

## Asset separation (mandatory)
1. `DEMO_AUC` is the existing, centralized, non-transferable game/demo accounting unit.
2. `AUC` is a future blockchain asset, only after an independently approved deployment.
3. A demo balance is not a claim on real AUC, money, or a future token allocation.
4. No automatic conversion, swap, airdrop, redemption, or migration from DEMO_AUC to AUC is promised.
5. Future migration, if any, requires a separately published eligibility policy, snapshot, approval and audit.

## Contract design principles
- Fixed supply is minted once in the constructor; no discretionary mint function.
- No hidden tax, blacklist, confiscation, or upgrade feature.
- The token itself has no owner-controlled pause or balance editing.
- Treasury release controls live in a separate Vault contract and cannot mint or change token balances.
- The token recognizes the four immutable-at-construction segment destinations exposed by the Vault; only the Vault can transfer AUC into those destinations. This prevents direct AUC funding from bypassing the Vault's timelock and per-segment budget controls.
- Treasury recipients must be fixed, separately deployed segment contracts; the Vault must not allow arbitrary recipient addresses.
- Emergency release is restricted to the Game Treasury destination, has a 10-minute delay and a maximum of 1,000,000 AUC per request.
- Normal Vault releases have a 48-hour delay and can be cancelled before execution.

## Non-goals
This specification does not create a token, guarantee value, promise exchange listings, or authorize deposits, investment, staking returns, cash-out, or real-money gaming.

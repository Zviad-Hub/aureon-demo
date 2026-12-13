# AUC Security, Operations and Launch Checklist

Status: **SEPOLIA PREPARATION ONLY — NOT READY FOR DEPLOYMENT OR MAINNET**

## Before any Sepolia deployment
- [ ] Confirm the exact active OKX account and Sepolia chain at signing time.
- [ ] Verify the founder wallet address from the connected wallet UI; an address pasted in chat is not proof of control.
- [ ] Deploy the segment destination contracts and review their exact code and addresses.
- [ ] Deploy the Treasury Vault with fixed segment destinations.
- [ ] Deploy AUREON Token with the founder wallet and Vault addresses.
- [ ] Configure the Vault's token address exactly once.
- [ ] Compile with pinned Solidity and OpenZeppelin versions.
- [ ] Run unit, integration, invariant and fuzz tests.
- [ ] Verify fixed total supply and both allocations.
- [ ] Verify the token constructor rejected any non-contract treasury recipient; independently confirm the deployed treasury address is the intended Vault.
- [ ] Verify Vault delays, cancellation, emergency limit, pause and recipient restrictions.
- [ ] Verify the AUC token binds the exact four Vault segment recipients and rejects direct AUC transfers to them unless the Vault is the sender.
- [ ] Verify the Vault rejects any token whose immutable `treasuryVault()` value does not equal the Vault address.
- [ ] Verify direct non-AUC ERC-20 or native-ETH transfers to segment contracts are prohibited operationally; the segment shells have no recovery function.
- [ ] Verify no path can route Player Protection funds to company or jackpot destinations.
- [ ] Verify deployment bytecode and source reproducibly.
- [ ] Use test wallets and testnet assets only; never commit private keys or seed phrases.

## Before mainnet
- [ ] Complete jurisdictional legal analysis, including Georgia and every intended market.
- [ ] Determine whether token issuance, distribution, exchange, custody, rewards or game integration triggers licensing, registration, disclosure, KYC/AML, sanctions or consumer-protection duties.
- [ ] Approve final game economics and publish allocation/vesting disclosures.
- [ ] Complete independent smart-contract audit and remediate all critical/high findings.
- [ ] Review treasury custody, key recovery and ownership-transfer process.
- [ ] Prepare incident response, monitoring and public communications.
- [ ] Verify chain, contract address, source code, deployer and ownership assumptions.
- [ ] Publish risk disclosures; do not promise price appreciation, profit or exchange listing.
- [ ] Obtain explicit founder go-live approval.

## Never do
- Never store wallet seed phrases or private keys in Supabase, GitHub, browser storage or support messages.
- Never expose Supabase service-role keys in client code.
- Never treat browser-generated game outcomes as evidence of earned token value.
- Never enable real deposits, withdrawals, cash-out or real-token wagering from this prototype.
- Never silently convert DEMO_AUC into AUC.

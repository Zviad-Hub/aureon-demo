# AUC Security, Operations and Launch Checklist

Status: **NOT READY FOR MAINNET**

## Before testnet
- [ ] Approve token name, symbol, decimals and supply policy.
- [ ] Pin Solidity compiler and OpenZeppelin dependency versions.
- [ ] Add unit, invariant, fuzz and deployment tests.
- [ ] Test constructor limits, transfers, zero addresses and total-supply invariants.
- [ ] Verify source and deployment bytecode reproducibly.
- [ ] Use test wallets only; never commit private keys or seed phrases.

## Before mainnet
- [ ] Complete jurisdictional legal analysis, including Georgia and every intended market.
- [ ] Determine whether token issuance, distribution, exchange, custody, rewards or game integration triggers licensing, registration, disclosure, KYC/AML, sanctions or consumer-protection duties.
- [ ] Approve final tokenomics and publish allocation/vesting disclosures.
- [ ] Complete independent smart-contract audit and remediate all critical/high findings.
- [ ] Review treasury custody; use hardware-backed multi-signature controls and documented recovery.
- [ ] Prepare incident response, monitoring, key rotation and public communications.
- [ ] Verify chain, contract address, source code, deployer and ownership assumptions.
- [ ] Publish risk disclosures; do not promise price appreciation, profit or exchange listing.
- [ ] Obtain explicit founder go-live approval.

## Never do
- Never store wallet seed phrases or private keys in Supabase, GitHub, browser storage or support messages.
- Never expose Supabase service-role keys in client code.
- Never treat browser-generated game outcomes as evidence of earned token value.
- Never enable real deposits, withdrawals, cash-out or real-token wagering from this prototype.
- Never silently convert DEMO_AUC into AUC.

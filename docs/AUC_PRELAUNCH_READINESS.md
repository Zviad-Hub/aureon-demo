# AUREON AUC — Pre-launch Readiness Checklist

Status: **WORKING DOCUMENT — NOT A DEPLOYMENT AUTHORIZATION**

This checklist tracks what must be understood, decided, tested and independently reviewed before a production AUC deployment. A green CI result is not an audit and does not authorize deployment.

## 1. Current candidate design

- Token: Aureon Coin (AUC), ERC-20, 18 decimals.
- Hard cap: 100,000,000 AUC.
- Initial mint: 100,000 AUC to a dedicated treasury address.
- Remaining possible issuance: 99,900,000 AUC, not minted at deployment.
- Additional minting: only the contract owner, bounded by the immutable cap.
- Ownership: OpenZeppelin Ownable2Step.
- Candidate production network: Base; not approved.
- Candidate market: AUC/WETH on Uniswap; no pool exists.
- DEMO_AUC remains a separate test-only internal credit and has no promised conversion to AUC.

## 2. Contract review still required

- [ ] Review the exact compiler version, optimizer settings, dependency lockfile and reproducible build.
- [ ] Independently review inheritance, constructor arguments, mint authorization, cap enforcement and ownership transfer.
- [ ] Confirm the production owner is a properly configured multisig before deployment; never deploy production with a personal hot wallet as owner.
- [ ] Decide whether a timelock or additional issuance delay is required. Do not add governance complexity without a clear policy.
- [ ] Decide whether burning is needed. The current candidate has no custom burn function.
- [ ] Review event monitoring and operational procedures for every mint and ownership change.
- [ ] Complete an independent smart-contract security audit and resolve all findings.
- [ ] Verify the final deployed bytecode and constructor parameters against the reviewed source.

## 3. Tokenomics decisions — not yet approved

- [ ] Confirm that 100,000,000 AUC is the appropriate hard cap.
- [ ] Confirm the 100,000 AUC initial issuance and its purpose.
- [ ] Define practical token utility before public distribution.
- [ ] Model user demand, token velocity, fees/sinks, rewards and unlock schedules.
- [ ] Approve or replace the illustrative allocation framework in AUC_TOKENOMICS.md.
- [ ] Define a transparent issuance schedule for any future minting.
- [ ] Define public reporting for treasury balances, mints, vesting and distributions.
- [ ] Complete jurisdiction-specific legal review, especially for gaming, prizes, deposits and cash-outs.

The draft allocation percentages are planning examples only. They are not encoded as fixed allocations and are not approved.

## 4. Treasury and multisig — do not configure yet

Before choosing signers, the founder must understand:
- what a private key controls;
- the difference between a wallet address and its signing keys;
- how hardware wallets and offline recovery work;
- what a multisig threshold means (for example, 2-of-3);
- who can propose, inspect and approve a transaction;
- how signers are replaced and what happens if a key is lost or compromised;
- how to verify addresses and transaction details independently.

Required later:
- [ ] Select a reputable multisig implementation/provider after a threat-model review.
- [ ] Select independent, suitable signers and document their responsibilities.
- [ ] Set the threshold and recovery procedure.
- [ ] Create and test the multisig with small, non-production test transactions.
- [ ] Verify the resulting address and configuration independently.
- [ ] Only then consider assigning token ownership to it.

No signer, provider, address or production treasury is selected by this document.

## 5. Network and market readiness

- [ ] Approve Base only after reviewing its bridge, sequencer, RPC and operational risks.
- [ ] Rehearse deployment and verification on Base Sepolia.
- [ ] Verify canonical token and WETH addresses and chain ID before any market transaction.
- [ ] Independently model pool ratio, depth, price impact and treasury exposure.
- [ ] Approve a separate liquidity budget that can tolerate loss.
- [ ] Never use player deposits, player balances, payout reserves or game prize funds as DEX liquidity.
- [ ] Decide LP custody, withdrawal policy, monitoring and emergency controls.
- [ ] Do not promise a fixed ETH price, guaranteed redemption, buyback, listing or profit.

## 6. AUREON player-fund protection

- [ ] Keep player liabilities, payout reserves, game prize bankroll, company operating funds and DEX liquidity separate.
- [ ] Verify real backing on-chain before recording a real withdrawable player claim.
- [ ] Atomically reserve maximum round exposure before accepting a cash-risk round.
- [ ] Integrate the same funded checks into every prize and treasure claim path.
- [ ] Test concurrent withdrawals, concurrent rounds, idempotency and failed payout recovery against a dedicated test database.
- [ ] Keep real payouts disabled until the reserve ledger, signer/relayer, reconciliation, monitoring and legal gates are complete.

## 7. Current verification and deployment status

- Contract and Edge Function CI passed for the latest recorded PR update.
- Tests are automated checks, not an independent audit.
- This PR is still a Draft and has not been merged.
- No production AUC token, Base treasury, Uniswap pool or production liquidity has been deployed.
- No production payout facility is enabled.
- The withdrawal migration in the PR has not been applied to the live Supabase database.
- The isolated game-solvency model is not yet wired into all live settlement and claim paths.

## 8. Release rule

Production deployment requires explicit founder approval after the learning and decision process, completed independent reviews, verified custody, rehearsals, legal review and documented operational controls. Until then, keep the candidate in draft and do not publish a production contract address or invite users to treat DEMO_AUC as real AUC.

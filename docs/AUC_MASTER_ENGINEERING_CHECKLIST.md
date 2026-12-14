# AUREON AUC — Master Engineering Checklist

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Overall status: **FOUNDATION / DESIGN AND TEST PREPARATION — NOT DEPLOYMENT-READY**

This is the working engineering checklist. “Completed” means the repository artifact or review exists; it does not mean audited, deployed, or production-ready.

## A. Completed in the repository

- [x] Fixed-supply AUC token foundation drafted: 100,000,000 initial/max supply, 100,000 personal allocation, 99,900,000 Vault allocation, no mint function.
- [x] Treasury Vault and four isolated segment shells drafted.
- [x] One-time token/segment wiring and fixed recipient checks drafted.
- [x] Timelocked Vault allocation model drafted: 48-hour normal delay; 10-minute emergency path limited to Game segment and 1,000,000 AUC per request.
- [x] Direct transfers to protected segments blocked by the token; Vault is the intended funding route.
- [x] Existing Vault/segment/token tests cover core wiring, access boundaries, budgets, delays, cancellation, and accounting sequences.
- [x] Game Treasury ↔ Player Protection funding architecture documented.
- [x] Atomic Vault-mediated funding interface and rollback test plan documented.
- [x] Game round record and state machine documented.
- [x] Player liability accounting and claim-authorization constraints documented.
- [x] Game Treasury implementation readiness blockers documented.
- [x] Current contract compatibility reviewed; no atomic settlement route exists yet.
- [x] Round accounting core specification written and verified.

## B. Immediate engineering work — before any real-value behavior

1. [ ] Implement the Game Treasury exposure/obligation accounting core only.
   - No ERC-20 transfers.
   - No player payout.
   - No arbitrary owner-set winning result or payout.
   - Keep the contract unusable for real wagers until custody and proof adapters are approved.
2. [ ] Add a dedicated Game Treasury test suite.
3. [ ] Add adversarial tests for duplicate transitions, overbooking, exact balance boundaries, invalid state changes, and unauthorized callers.
4. [ ] Add invariant/fuzz tests proving aggregate exposure and obligations always equal the sum of their round records.
5. [ ] Run local compile and the complete Hardhat test suite; record exact commit and results.
6. [ ] Review gas costs, storage layout, event coverage, and failure/retry behavior.

## C. Decisions still needed — do not invent defaults

- [ ] **Stake custody:** where stake is held, when it becomes final, whether principal is returned, and the source of any refund.
- [ ] **Randomness:** selected proof system/provider, request lifecycle, proof verification, finality depth, timeout and reorg handling.
- [ ] **Game math:** final paytable, RTP, symbol odds, maximum award, immutable game versions, and maximum total player outflow.
- [ ] **Fee arithmetic:** exact bases and order for the 7% company share, 93% player allocation, 1% jackpot carve-out, and separate 1% withdrawal/network fee; rounding and dust examples.
- [ ] **Buffers:** exact Game Treasury operating buffer and Player Protection solvency buffer, with safe change rules.
- [ ] **Void/refund/dispute:** deterministic conditions, authority, evidence, timing, refund path and terminal states.
- [ ] **Operational roles:** exact permissions for opening rounds, confirming custody, verifying results, pausing, disputes, and submitting settlement IDs. The founder wallet must not approve ordinary player withdrawals.
- [ ] **Claim execution:** choose and review whether players submit claims directly or a restricted relayer/claim-authorizer submits them; no key selected yet.
- [ ] **Gas policy:** who pays claim transaction gas initially and whether sponsored gas is later supported.

## D. Later contract implementation

- [ ] Implement the selected stake custody/confirmation adapter.
- [ ] Implement the independently reviewed randomness/finality verifier.
- [ ] Implement proof-derived result finalization using immutable paytable versions.
- [ ] Implement atomic Game Treasury → Vault → Player Protection funding with exact balance-delta checks and full rollback.
- [ ] Implement Player Protection liability ledger and player-initiated claims.
- [ ] Ensure claims of already funded, finalized liabilities do not need founder OKX approval or routine admin approval.
- [ ] Implement separate jackpot accounting only after published rules, odds, caps and funding policy are frozen.
- [ ] Implement Company Treasury accounting and withdrawal policy separately.
- [ ] Reconcile on-chain events and balances with the backend; backend must not be the financial source of truth.

## E. Verification and launch gates

- [ ] Full local compile and test suite green on the final candidate commit.
- [ ] Invariant, fuzz, adversarial, replay, reentrancy, pause and failure-injection tests green.
- [ ] Independent smart-contract security review/audit and remediation.
- [ ] Reproducible Sepolia deployment rehearsal using test assets only.
- [ ] Verify constructor addresses, owner, fixed recipients, token binding, budgets, and all emitted events independently.
- [ ] Verify player claim lifecycle and concurrent claims on Sepolia.
- [ ] Legal/compliance, consumer disclosures, tax, payments and jurisdiction review by qualified professionals.
- [ ] Separate explicit approval before any production deployment, real-value funding, liquidity provision, or irreversible wallet action.

## F. Explicitly not done / safety boundary

- No AUC contract is represented as deployed or audited.
- No AUC has been minted or transferred on-chain by this work.
- No Mainnet or Uniswap/liquidity action has been performed.
- No production game, Supabase project, player balance, or live DEMO_AUC logic has been changed.
- The live demo remains separate from this contract foundation.
- Sepolia contract work must not silently reuse the demo treasury as a future real-money treasury.
- Do not request or share wallet seed phrases, private keys, passwords, or OTP codes.

## G. Current next step

Implement and test the isolated Game Treasury accounting core only after the stake-custody and proof-verifier authority boundaries are concretely specified. Until then, preserve the locked shell and keep stake custody, randomness, payout and all token transfers disabled. Once this is tested, resolve the blockers in section C before connecting external custody or proof systems.

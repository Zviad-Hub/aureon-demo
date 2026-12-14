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
- [x] Pure Solidity exposure/obligation arithmetic library added; it has no roles, token calls, round authority, or payout path.
- [x] Test-only harness added for the pure accounting library.
- [x] Dedicated arithmetic tests cover reservation limits, exact obligation movement, zero-payable outcomes, overflow rejection, and deterministic invariant ranges.
- [x] GitHub Actions compile and full Hardhat suite passed for commit `cde3c123a6f6fe02fb6cc38cf035ef3567003919`.
- [x] Additional invariant/monotonicity test run passed for commit `686f65ed035efa0bee29b71f04f81824039823c0` (run [49260926977](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49260926977)).
- [x] Round authority boundaries documented: player, browser, backend, relayer, stake custodian, proof verifier, Game Treasury, Vault, Player Protection and founder capabilities separated.
- [x] Stake-custody source review completed: current token blocks player transfers directly into a segment; current Vault has no player stake-ingress route; current segment has no refund/outbound path.
- [x] Candidate custody paths and principal-liability accounting implications documented without silently selecting an architecture.

## B. Immediate engineering work — before any real-value behavior

1. [x] Implement pure exposure/obligation arithmetic primitives and keep them isolated from all token-transfer and payout paths.
2. [x] Add a dedicated test harness and arithmetic test suite.
3. [x] Cover zero exposure, overbooking, exact payable caps, zero-payable outcomes, and checked overflow.
4. [x] Add deterministic invariant-style tests for the available-balance formula and monotonicity of protected commitments.
5. [x] Write the authority boundary and finality gates before integrating the primitives into the actual Game Treasury.
6. [x] Inspect the existing token/Vault routing and identify the missing player stake-ingress/refund path.
7. [ ] Select and specify a stake custody route, including how player principal is kept out of free Game Treasury liquidity.
8. [ ] Resolve round-opening authorization and proof/finality protocol sufficiently to define safe state-transition inputs.
9. [ ] Extend the accounting model and tests for player-principal liabilities if the selected custody design holds principal in Game Treasury.
10. [ ] Implement a transfer-free Game Treasury round ledger only after those inputs are fixed.
11. [ ] Add adversarial round-state tests for duplicate transitions, unauthorized callers, dispute/void/refund boundaries, and replay.
12. [ ] Run and verify the complete Hardhat suite on the ledger candidate commit.
13. [ ] Review gas costs, storage layout, event coverage, and failure/retry behavior.

## C. Decisions still needed — do not invent defaults

- [ ] **Stake custody:** where stake is held, when it becomes final, whether principal is returned, and the source of any refund. Current token/Vault routing has no player deposit path.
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

The pure arithmetic foundation and its deterministic invariant tests are implemented and green, but they are not integrated into `AureonGameTreasury`; that contract remains a locked shell. Round authority boundaries are documented. A source review also confirmed that the current token/Vault architecture cannot accept player stakes directly into Game Treasury, so stake ingress and refund custody must be designed before round-state Solidity is implemented. Next, select a custody model, define how player principal is excluded from free liquidity, and freeze the proof/finality and opening-authority interfaces. Keep real wagering, randomness acceptance, payout and all token transfers disabled until those gates pass.

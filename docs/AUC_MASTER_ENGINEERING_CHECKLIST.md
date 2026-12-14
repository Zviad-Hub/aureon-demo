# AUREON AUC — Master Engineering Checklist

Status date: 2026-12-14  
Branch: token/auc-sepolia-foundation  
Overall status: **FOUNDATION / DESIGN AND TEST PREPARATION — NOT DEPLOYMENT-READY**

“Completed” means the repository artifact or review exists; it does not mean audited, deployed, or production-ready.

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
- [x] Pure Solidity exposure/obligation arithmetic library and test-only harness added.
- [x] Arithmetic tests cover reservation limits, exact obligation movement, zero-payable outcomes, overflow rejection and deterministic invariant ranges.
- [x] GitHub Actions full Hardhat suite passed for commit cde3c123a6f6fe02fb6cc38cf035ef3567003919.
- [x] Additional invariant/monotonicity tests passed for commit 686f65ed035efa0bee29b71f04f81824039823c0 (run 49260926977).
- [x] Round authority boundaries documented.
- [x] Fixed-supply deployment order, one-time wiring sequence, post-deployment assertions and hard-stop conditions documented; this is an offline runbook only, not a deployment or production-readiness claim.
- [x] Treasury Vault/token/segment source-level trust-boundary review and adversarial test matrix documented; this is a review aid, not an independent audit.
- [x] Stake-custody source review completed: current token blocks player transfers directly into a segment; current Vault has no player stake-ingress route; current segment has no refund/outbound path.
- [x] Candidate custody paths and principal-liability accounting implications documented.
- [x] Player-called Vault-mediated atomic stake-ingress flow drafted, including exact transfer checks, frozen-round matching, rollback, transient-balance isolation, and adversarial test requirements.
- [x] Post-round allocation/refund/fee accounting policy draft written, with principal, exposure, prize, refund, company, jackpot, player-liability and withdrawal-fee buckets kept separate.
- [x] Randomness proof and round-finality architecture draft written, including Chainlink VRF v2.5 candidate review, request/round binding, anti-reroll rules, callback isolation, finality, timeout and adversarial test requirements.
- [x] 5×3 game-math and maximum-exposure specification drafted: reel-strip probability model, win-model requirements, RTP distinction, exhaustive maximum-outflow calculation, jackpot separation and immutable versioning.
- [x] Standalone off-chain fixed-reel analyzer and Node.js test file added; the analyzer exhaustively enumerates five-reel stop tuples and reports exact RTP fractions and maximum evaluator-reported outflow.
- [x] Execute the standalone fixed-reel and finite-feature analyzer tests locally: 11 tests passed on the feature-analyzer work session; no GitHub Actions run is implied. Independently validate evaluators against approved game rules; no approved reel strips/paytable exist yet.
- [x] Extend fixed-reel analyzer output with mandatory, exactly reconciled per-source player-outflow breakdowns and independent maximum exposure by source (e.g. GAME vs JACKPOT).
- [x] Add a separate exact-rational finite-outcome analyzer for explicitly enumerated feature paths, weighted RTP, expected source outflow and per-source maximum exposure; feature completeness remains caller responsibility.
- [x] Write a feature-rule freeze matrix covering Wild/Joker, Scatter, free spins, retriggers, multipliers, finite bonus branches, symbol-triggered Jackpot, stake principal, rounding and termination caps.

- [x] Inspect the live DEMO_AUC source separately from the proposed five-reel AUC model; record the current independent-cell generator, modulo sampling bias, floating-point payout evaluator, selected-row allocation, Joker/run behavior, treasure threshold and UI copy inconsistencies. These are observed demo behaviors only, not approved AUC rules; no live demo code was changed.
- [x] Add a reproducible exact finite-outcome enumerator for the legacy demo game; compute the observed expected return after rounding, maximum win multiplier and stake/SQL allowlist mismatch. Results are demo-only and do not approve AUC economics.
- [x] Add a test-only round-ledger reference model and seven lifecycle tests for exposure reservation, overbooking, finalization, loss, cancellation, exact funding receipt and replay rejection; this is not production contract code.
- [x] Add the storage-backed Solidity `AureonGameRoundLedger` internal library, an unrestricted test-only harness, and eight Hardhat lifecycle tests, including a deterministic 20-round aggregate invariant sequence. GitHub Actions compiled the library and all eight new lifecycle tests passed; the complete Hardhat suite passed with 54 tests. The library is not wired into `AureonGameTreasury`.
- [x] Specify Player Protection Reserve accounting vocabulary, atomic liability funding, permissionless/direct player claim requirements, recipient binding, solvency/reallocation invariants, fee-policy hold points and adversarial test matrix; design only, no payout code.
- [x] Translate Player Protection claim design into a proposed Solidity interface boundary, atomic Game Treasury → Vault → Player Protection funding sequence, storage model, direct-claim behavior and adversarial/invariant test plan; interface remains illustrative and no payout code exists.
- [x] Document shared AUC platform ↔ multi-game integration boundary, wallet signature/binding lifecycle, immutable per-round wallet snapshots, game isolation, frontend rollout sequence and merge blockers; plan only, no live game or wallet code changed.
- [x] Specify player principal custody/refund accounting separately from winnings, company revenue, jackpot and free game liquidity; define principal subledger, refund state machine, double-counting guards and unresolved economic-policy hold points; design only, no ingress/refund code.
- [x] Document randomness protocol selection scorecard, round-bound proof context, deterministic outcome derivation, reorg/finality, timeout/refund and provider-outage behavior; no provider or verifier selected.
- [x] Define shared AUC platform responsibilities and per-game adapter boundary, immutable game/rules snapshots, per-game exposure isolation, wallet binding and multi-game rollout gates.
- [x] Implement `IAureonGameAdapter` view-only ABI and append-only `AureonGameAdapterRegistry`: owner-only registration, strictly increasing per-game versions, pinned runtime code hash/rules/config identity, historical version preservation and fail-closed resolution checks. Registry tests added; this remains scaffolding, not a production game adapter, independent audit or game approval.
- [x] Extend the transfer-free round-ledger prototype to store a complete adapter snapshot per round (game ID/version, adapter address/runtime code hash, rules hash and configuration hash); reject incomplete snapshots and test immutable round reads. The future authorized round controller must resolve the registry record before passing the snapshot; this wiring is not implemented.

## B. Immediate engineering work — before any real-value behavior

1. [x] Implement pure exposure/obligation arithmetic primitives isolated from token-transfer and payout paths.
2. [x] Add a dedicated test harness and arithmetic test suite.
3. [x] Cover zero exposure, overbooking, exact payable caps, zero-payable outcomes and checked overflow.
4. [x] Add deterministic invariant-style tests for available-balance formula and monotonicity of protected commitments.
5. [x] Write authority boundary and finality gates before integrating primitives into Game Treasury.
6. [x] Inspect existing token/Vault routing and identify missing player stake-ingress/refund path.
7. [x] Draft a Vault-mediated player stake-ingress interface and required atomicity/security tests.
8. [ ] Freeze custody architecture together with refund and post-round stake allocation policy.
9. [ ] Select and fund a randomness provider only after completing the documented scorecard; protocol binding, callback failure, timeout, reorg and finality policy are specified, but provider/verifier remain unselected.
10. [ ] Define round-opening authorization and proof/finality protocol sufficiently to specify safe state-transition inputs.
11. [ ] Extend accounting model/tests for player-principal liabilities if principal is held in Game Treasury.
12. [ ] Integrate and harden the transfer-free round ledger in `AureonGameTreasury` only after custody, authorization and randomness inputs are fixed; a standalone internal library now exists but is not wired into the production segment shell.
13. [ ] Add adversarial round-state tests for duplicate transitions, unauthorized callers, dispute/void/refund boundaries and replay.
14. [ ] Run and verify complete Hardhat suite on ledger candidate commit.
15. [ ] Review gas costs, storage layout, event coverage and failure/retry behavior.

## C. Decisions still needed — do not invent defaults

- [ ] **Stake custody and refund:** where principal is held, when it becomes final, whether it is returned, and the source/conditions for refunds. Current token/Vault has no player deposit path.
- [ ] **Post-round stake allocation:** exact path for principal, company share, player allocation, jackpot carve-out and any refund without bypassing fixed segment restrictions.
- [ ] **Randomness provider selection:** compare current official network support, verifier, proof format, funding/subscription, cost, callback gas, confirmations, timeout and reorg behavior. No provider is selected; earlier Chainlink VRF v2.5 mention remains only a candidate, not a decision.
- [ ] **Game math:** final reel strips, symbol odds, paylines/win model, paytable, RTP target, stake tiers, feature rules, jackpot caps and exact maximum total player outflow. The specification and standalone exhaustive fixed-reel analyzer are in the repo; 11 analyzer tests passed locally, but actual game values remain unselected.
- [ ] **Fee arithmetic:** exact bases/order for 7% company share, 93% player allocation, jackpot carve-out and separate withdrawal/network fee; rounding and dust examples.
- [ ] **Buffers:** exact Game Treasury operating buffer and Player Protection solvency buffer, with safe change rules.
- [ ] **Void/refund/dispute:** deterministic conditions, authority, evidence, timing, refund path and terminal states.
- [ ] **Operational roles:** permissions for opening rounds, confirming custody, verifying results, pausing, disputes and submitting settlement IDs. Founder wallet must not approve ordinary player withdrawals.
- [ ] **Claim execution:** the design baseline is a direct player claim to the wallet bound to the funded liability; a future relayer requires narrowly scoped signed authorization. Gas payer and any relayer design remain unselected.
- [ ] **Gas policy:** who pays claim gas initially and whether sponsored gas is later supported.

## D. Later contract implementation

- [ ] Implement selected stake custody/confirmation and refund adapter.
- [ ] Implement independently reviewed randomness/finality verifier.
- [ ] Implement proof-derived result finalization using immutable paytable versions.
- [ ] Implement atomic Game Treasury → Vault → Player Protection funding with exact balance-delta checks and full rollback.
- [ ] Implement Player Protection liability ledger and player-initiated claims.
- [ ] Ensure finalized funded claims need no founder OKX approval or routine admin approval.
- [ ] Implement separate jackpot accounting only after published rules, odds, caps and funding policy are frozen.
- [ ] Implement Company Treasury accounting and withdrawal policy separately.
- [ ] Reconcile on-chain events/balances with backend; backend is not financial source of truth.

## E. Verification and launch gates

- [ ] Full local compile and test suite green on final candidate commit.
- [ ] Invariant, fuzz, adversarial, replay, reentrancy, pause and failure-injection tests green.
- [ ] Independent smart-contract security review/audit and remediation.
- [ ] Reproducible Sepolia deployment rehearsal using test assets only.
- [ ] Independently verify constructor addresses, owner, fixed recipients, token binding, budgets and events.
- [ ] Verify player claim lifecycle and concurrent claims on Sepolia.
- [ ] Legal/compliance, consumer disclosures, tax, payments and jurisdiction review by qualified professionals.
- [ ] Separate explicit approval before production deployment, real-value funding, liquidity provision or irreversible wallet action.

## F. Explicitly not done / safety boundary

- No AUC contract is represented as deployed or audited.
- No AUC has been minted or transferred on-chain by this work.
- No VRF subscription has been created or funded; no VRF request has been sent.
- No Mainnet or Uniswap/liquidity action has been performed.
- No production game, Supabase project, player balance or live DEMO_AUC logic has been changed.
- The live demo remains separate from this contract foundation.
- Sepolia contract work must not silently reuse the demo treasury as a future real-money treasury.
- Never request or share wallet seed phrases, private keys, passwords or OTP codes.

## G. Current next step

The five-game source inventory found one 5×3 demo implementation with three worlds; four additional independent game sources are not present in the inspected repository root and their source locations remain an integration blocker. The inventory and intake checklist are in `AUC_FIVE_GAME_SOURCE_INVENTORY.md`. The Player Protection Reserve and permissionless-claims design plus a proposed contract interface/test plan are documented, including the current Vault limitation, a narrow atomic Game Treasury → Vault → Player Protection route, gross-liability accounting, bound-wallet claims, rollback, solvency and adversarial tests; no claim or atomic settlement code exists yet. A shared AUC platform / multi-game integration plan is documented, including wallet-signature binding, immutable per-round wallet snapshots, game isolation and live-game merge blockers; no wallet connector or live game code has been changed. Player principal custody/refund accounting is separately specified from winnings and free game liquidity; no stake ingress or refund code exists. The randomness/finality policy and provider-selection scorecard are documented, but no provider has been selected or funded and no verifier exists. The shared game adapter ABI, append-only registry, per-round adapter snapshots and a registry-resolving round-controller scaffold exist. The controller validates canonical config, reserves adapter-computed maximum exposure and role-gates result transitions; stake confirmation is now restricted to a one-time configured Vault boundary, while actual Vault token ingress, randomness proof verification, refunds and atomic payout remain unimplemented. No game rules approval or payout implementation exists. The pure accounting arithmetic foundation and its deterministic invariant tests were green on their recorded commits, but they are not integrated into AureonGameTreasury; that contract now has a Vault-only per-round principal-recording subledger, but still has no player deposit forwarding, principal allocation/refund or payout route. Keep actual reel strips, paytable, RTP, maximum exposure, fee arithmetic, buffer values, custody/refund policy, randomness provider and round authorization unresolved until evidenced and frozen. No AUC contract is deployed; no live DEMO_AUC logic has changed.
- [x] Define the canonical AUC game configuration envelope, immutable per-game version/hash rules, integer base-unit requirements, finite feature bounds, source-separated maximum-exposure artifact and multi-game platform boundary; schema draft only, no game-specific values approved and no runtime validator/contract integration yet.
- [x] Implement a JavaScript AUC game-config validator using EVM-compatible Keccak-256 canonical JSON hashing; enforce strict top-level/nested schema keys, declared symbol registry references, stake/reel/feature bounds, draft blockers and a separate release-evidence completeness check. Evidence completeness is not authenticated approval or deployment authorization.
- [x] Add Node tests for unknown-field rejection, undeclared symbols and release-evidence/config-hash mismatch.
- [x] Add a GitHub Actions workflow for fixed-reel math, finite-feature, canonical config and Hardhat contract tests; split steps isolated and fixed a release-evidence date-regex bug. Verified green on commit `62e8f8d31f17b70dbf90edaead1b5f0a45aa1c1a`: 6 fixed-reel tests, 5 finite-feature tests, 9 config tests, 25 Solidity files compiled and 54 Hardhat tests passed. The separate deployment-console workflow also passed its compile/test/build steps on the same commit.
- [x] Inspect the accessible AUREON repository for game sources: one 5×3 DEMO_AUC implementation in root `index.html` with three selectable worlds was found; four additional independent game source locations were not present in the inspected root. Inventory and intake requirements are documented in `AUC_FIVE_GAME_SOURCE_INVENTORY.md`.

- [x] Add registry-resolving round-controller scaffold: resolve exact game/version, validate canonical config hash, ask adapter for maximum player outflow, reserve against live Game Treasury segment balance, persist frozen config, and re-resolve the adapter before result derivation. Role-gated operator/custody/randomness boundaries and controller tests added. This is not a production custody or randomness verifier.
- [x] Verify controller integration commit `a5d2c28b95cc5be9fc87aa9f7e3d7b705428e6fc`: GitHub Actions contract workflow compiled 30 Solidity files and passed 75 Hardhat tests; validation workflow also passed. The test-only mock treasury and mutable mock adapter are never deployable.
- [ ] Replace trusted custody/randomness role boundaries with independently reviewed on-chain custody and proof/finality verifiers before any value-bearing deployment.

- [x] Implement isolated Player Protection gross-claim ledger: only the fixed configured Vault can record a uniquely identified, fully balance-backed claim; each claim freezes player reference, wallet, round and rules version; the bound wallet alone can claim the full gross amount once. Claim state is set before transfer under reentrancy guard and exact reserve/recipient token deltas are checked. No owner sweep, arbitrary recipient, partial payout or fee deduction.
- [x] Verify Player Protection implementation on commit `3179fb50874e800b65960b5c59699447b09b41ae`: Solidity compilation and the full Hardhat contract-test step passed; GitHub Actions validation workflow also passed.
- [ ] Implement and adversarially test the atomic Game Treasury → Vault → Player Protection settlement route, including exact source obligation reduction and same-transaction claim funding. Until this is complete, the new reserve cannot receive production-funded claims.
- [ ] Implement stake custody, principal/refund liability separation, randomness proof/finality verification, and final payout/fee arithmetic before any value-bearing play.


- [x] Add `AUC_ATOMIC_PLAYER_SETTLEMENT_ROUTE.md`: inspect the live controller, ledger, Vault, Game Treasury and Player Protection contracts; specify the all-or-nothing settlement sequence, zero-payable loss distinction, external-call rollback requirements and adversarial test gates. This is a design decision only; no settlement code or deployment was performed.
- [ ] Implement the route only after exact-amount Game Treasury authorization, one-time controller/Vault binding, stake-principal custody/refund, and randomness/finality dependencies are resolved. The current ledger's `markFunded` transition is restricted to positive `RESULT_FINALIZED` rounds; zero-payable losses do not create claims.


- [x] Pin the declared player stake amount in every round record and require the custody-verifier boundary to confirm an exact amount match before the round can advance to `STAKE_CONFIRMED`. Added mismatch-rejection tests to both the storage-backed ledger harness and registry-resolving controller tests. This is amount-consistency bookkeeping only: the current verifier remains trusted, no token ingress/escrow/refund has been implemented, and no on-chain proof of receipt is performed by this change.
- [ ] Replace the trusted custody-verifier assertion with an atomic, balance-delta-checked player stake ingress route and a principal refund path. The token's protected-segment transfer restriction and the Vault's current owner-timelocked allocation path must be accounted for; do not bypass either restriction.


- [x] Add a one-time configured stake-Vault boundary to the round controller, expose frozen round stake terms, and disable the legacy trusted-verifier-only stake-confirmation bypass. Controller tests verify wrong callers, wrong amounts, duplicate Vault binding and valid Vault-only state transition.
- [x] Add a Game Treasury per-round principal subledger. Only its fixed Vault may record a principal, and the record is derived from the controller's frozen player reference, wallet and amount while the round is OPEN; duplicate records and invalid terms revert. No allocation/refund transition is enabled.
- [x] Verify commit `1dc0a1cbca515d9b4e0aac6b439d77ac77003d29`: GitHub Actions contract checks and foundation checks passed; full Hardhat suite reports 92 passing. Compilation success is confirmed.
- [ ] Implement the actual Vault `depositRoundStake` path: exact player allowance/transferFrom, exact Vault and Game Treasury balance deltas, principal recording, and controller confirmation in one atomic transaction. The new principal subledger is not proof that tokens have been received until this route exists.

## H. Latest verified implementation update — 2026-12-14

Verified against commit `de16fe48514037ff36fcd9086c9f1203e75ee586` on branch `token/auc-sepolia-foundation`.

- [x] Controller stake confirmation is Vault-only; the legacy verifier-based `confirmStake` entry point always reverts.
- [x] Controller exposes frozen round stake terms for the Vault to validate.
- [x] Game Treasury has a Vault-only per-round principal subledger with HELD / ALLOCATED / REFUNDABLE / REFUNDED states and aggregate counters. Only HELD receipt is implemented; the later transitions are not.
- [x] Treasury Vault has a one-time stake-ingress binding that cross-checks controller, Vault, Game Treasury and token addresses.
- [x] Vault `depositRoundStake` checks frozen player wallet, exact stake amount, OPEN status and exact ERC-20 allowance; it verifies exact token balance deltas, forwards the stake, records principal and confirms the round in one atomic transaction.
- [x] GitHub Actions contract checks passed on this exact commit (run `49294264994`).
- [x] GitHub Actions foundation checks passed on this exact commit (run `49294264805`).
- [ ] Implement explicit terminal VOID_REFUNDABLE authorization and the full-principal refund transfer. No refund function exists yet.
- [ ] Define and implement normal-round principal allocation/consumption; the 7% / 93% economics and separate withdrawal fee still need exact bases, order and rounding.
- [ ] Add adversarial coverage for pause interactions, token behavior, interleaved round ingress, and principal-liability conservation before considering the ingress production-ready.

This update supersedes earlier statements in this checklist and the ingress design draft that said no player stake-ingress route existed. The implementation is still a test foundation only: no AUC contract deployment, mint, live-value transfer, randomness proof verification, normal-loss allocation, refund, or winnings payout has been performed.

## H. Verified implementation delta — 2026-12-14

This section supersedes older checklist bullets above that describe player stake ingress as merely proposed or say that no player deposit path exists.

- [x] Controller now has a one-time configured stake Vault; the legacy custody-verifier `confirmStake` entry point is disabled and reverts.
- [x] Controller exposes immutable round stake terms for the Vault to validate.
- [x] Game Treasury records exact per-round principal on Vault-only receipt and tracks HELD / ALLOCATED / REFUNDABLE / REFUNDED aggregate counters. Only HELD receipt is implemented; the other state transitions are not.
- [x] Vault `depositRoundStake` checks the frozen player wallet, exact amount, OPEN state and exact allowance; it verifies exact balance deltas, forwards funds to Game Treasury, records principal and confirms the round atomically.
- [x] Game Treasury `availableGameLiquidity` subtracts HELD, ALLOCATED and REFUNDABLE principal from its token balance and fails closed if those protected liabilities are under-backed.
- [x] Round controller now reserves new maximum player exposure only against `availableGameLiquidity`, not the gross Game Treasury token balance.
- [x] Added ingress test coverage asserting held player principal is excluded from free game liquidity and cannot be reused to back another round's exposure.
- [ ] Re-run and verify the complete contract and foundation workflows on the latest commit after correcting the test assertion to distinguish free Game liquidity from free liquidity after round exposure reservation.
- [ ] Implement a controller-authorized terminal `VOID_REFUNDABLE` state and a one-time full-principal refund to the frozen wallet. No refund transfer function exists.
- [ ] Define and implement normal-loss principal allocation/consumption and the exact 7% / 93% fee bases, order and rounding.
- [ ] Add adversarial/fuzz coverage for pause interactions, unusual ERC-20 behavior, multiple interleaved rounds, principal-liability conservation and refund races.

Implementation remains a test foundation only. No deployment, mint, live-value transfer, randomness proof verification, normal-loss allocation, refund or winnings payout has been performed.

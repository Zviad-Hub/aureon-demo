# AUREON — Game Treasury Implementation Readiness Gate

Status: **ENGINEERING GATE — DESIGN ONLY; NO AUC WAGERING OR PAYOUTS ENABLED**

This document consolidates the decisions and evidence required before replacing the locked Game Treasury shell with round/exposure accounting. It does not authorize deployment, real-value play, or changes to the live DEMO_AUC game.

## 1. Confirmed project constraints

- AUC has a fixed maximum and initial supply of 100,000,000 tokens; no future mint function.
- The founder's personal OKX wallet is the intended Vault owner. No multisig owner arrangement is part of the current plan.
- Ordinary player withdrawals of already-funded, finalized Player Protection liabilities must not require founder OKX approval or routine admin approval.
- Game Treasury must not spend Player Protection, Jackpot, or Company segment funds.
- The game must reserve worst-case player outflow before accepting a stake.
- A player liability is created only in the same atomic transaction that transfers the exact AUC into Player Protection.
- The current demo remains DEMO_AUC-only. Sepolia contracts are a test foundation, not production payout authorization.

## 2. Verified stake-routing constraint

The current AUC token blocks direct ERC-20 transfers and transferFrom into any fixed segment unless the sender is the Treasury Vault. The current Vault has no player-facing stake deposit route; its existing owner-only releases are timelocked and consume treasury segment budgets. The Game Treasury segment is a locked shell with no outbound or refund path.

Therefore the current contracts cannot accept a player stake. A frontend/backend payment notification must never be treated as proof of stake custody.

A candidate Vault-mediated atomic ingress design and alternatives are documented in [AUC Stake Custody Compatibility Review](./AUC_STAKE_CUSTODY_COMPATIBILITY_REVIEW.md). A more detailed player-called atomic ingress interface draft is in [AUC Atomic Player Stake Ingress Draft](./AUC_ATOMIC_PLAYER_STAKE_INGRESS_DRAFT.md). The ingress option remains provisional; no option has been implemented or approved.

If player principal is held in Game Treasury, it must be separately accounted as protected principal/refund liability (illustratively S) and excluded from free liquidity:

available = max(0, G - R - O - S - B_G - P_G)

If principal is held outside Game Treasury, avoid double-counting it in this formula. The final equation depends on the selected custody model.

## 3. Decisions still required before production round logic

| Decision | Why it blocks implementation | Required evidence / output |
|---|---|---|
| Stake custody and refund model | Determines what balance is actually liquid, who holds principal, and how failed/reorganized deposits are refunded. Current token/Vault routing does not support player stake ingress. | Complete deposit, confirmation, refund and custody flow; exact on-chain source of truth; principal-liability treatment. |
| Randomness and finality protocol | Without it, a caller or backend could choose the outcome or finalize too early. | Selected independently reviewable proof protocol, verifier, confirmation depth, timeout and reorg behavior. |
| Versioned paytable and maximum outflow | Exposure must cover the largest possible player-directed transfer, not expected payout. | Immutable game/paytable version, exact gross-versus-net definition, maximum outflow formula and boundary examples. The calculation framework is drafted in [5×3 Game Math and Maximum Exposure Specification](./AUC_GAME_MATH_AND_MAXIMUM_EXPOSURE_SPEC_DRAFT.md); actual strips, odds, paytable and caps remain unselected. |
| Round authorization model | Determines who may open, confirm stake, request proof and submit finalization without granting arbitrary payout authority. | Explicit role/capability matrix; no caller-supplied winning result, payout amount or recipient. |
| Operational buffer policy | The solvency equation cannot be safely evaluated without a defined protected buffer and controlled update rule. | Buffer amount/formula, who may propose changes, delay, event and pause behavior. |
| Void/refund policy | A timeout or provider failure must not erase a player's accepted stake or free reserved funds prematurely. | Published deterministic conditions, refund source, exact amount and terminal-state rules. |
| Fee and allocation arithmetic | The agreed 7% company / 93% player allocation and jackpot carve-out need an exact calculation order. | Fee bases, gross/net treatment, integer rounding, dust handling and worked examples. |

No values or providers are silently selected by this readiness document.

## 4. Prototype ledger status and implementation sequence after the decisions are frozen

A storage-backed, transfer-free `AureonGameRoundLedger` internal library now exists with a test-only harness. GitHub Actions compiled the Solidity and passed the eight new lifecycle tests, including a deterministic 20-round aggregate invariant sequence; the complete Hardhat suite passed with 54 tests. This is a tested prototype primitive, not a deployed or integrated Game Treasury: the production `AureonGameTreasury` remains a locked shell. The library deliberately does not authenticate callers, verify stake custody or randomness, enforce pause policy, or move tokens. Its `confirmStake`, `finalize` and `markFunded` entry points are internal state helpers; a production caller must gate them with independently verified evidence, and `markFunded` must execute atomically with the matching Player Protection liability increase.



1. **Stake custody ingress and refund:** review and freeze the selected atomic custody route, post-round principal disposition, refund policy and principal accounting.
2. **Round accounting core:** immutable round terms, unique IDs, state transitions, aggregate exposure and finalized-obligation counters. No randomness shortcut and no outbound transfer.
3. **Adversarial tests:** duplicate IDs, changed terms, concurrent reservations, exact liquidity boundary, one-base-unit overflow, invalid transitions, pause and fuzz/invariant tests.
4. **Proof and finality adapter:** implement only the selected reviewed protocol; prove that result and payout are derived from immutable terms.
5. **Atomic funding handoff:** fixed Game Treasury → Vault → Player Protection route; exact source decrease, Vault transit increase, destination increase, and Vault return to its original balance; all-or-nothing rollback.
6. **Player Protection liability and claim path:** unique liabilities, aggregate solvency, reservation/retry protection, and player-initiated claims with no founder approval for ordinary finalized claims.
7. **Independent review and testnet rehearsal:** full deployment rehearsal and verification before any production decision.

## 5. Non-negotiable invariants

- Available Game Treasury liquidity subtracts every protected commitment, including open exposure, finalized unpaid obligations, any player principal held there, approved buffer, and pending source-side reallocation.
- R equals the sum of maximum exposure for all open rounds.
- O equals finalized unpaid Game Treasury obligations not yet transferred to Player Protection.
- Player principal is not free house liquidity and cannot be counted twice.
- A round, stake, result, refund, settlement or liability cannot be counted or processed twice.
- A payout never exceeds the immutable maximum reserved for that round.
- The player's destination wallet is frozen before the round is accepted.
- A failed leg of the atomic handoff reverts every state and token-balance change.
- A timeout is not proof of transaction failure; canonical chain state must be reconciled before retry.
- Pausing new rounds never erases existing obligations or blocks already-funded player claims.

## 6. Related engineering documents

- [Master engineering checklist](./AUC_MASTER_ENGINEERING_CHECKLIST.md).\n- [5×3 Game Math and Maximum Exposure Specification](./AUC_GAME_MATH_AND_MAXIMUM_EXPOSURE_SPEC_DRAFT.md).
- [Round accounting core specification](./AUC_GAME_TREASURY_ROUND_ACCOUNTING_CORE_SPEC.md).
- [Round authority boundaries](./AUC_GAME_ROUND_AUTHORITY_BOUNDARIES.md).
- [Stake custody compatibility review](./AUC_STAKE_CUSTODY_COMPATIBILITY_REVIEW.md).
- [Player principal custody and refund accounting specification](./AUC_PLAYER_PRINCIPAL_CUSTODY_AND_REFUND_ACCOUNTING_SPEC.md).
- [Shared AUC platform and game adapter boundary](./AUC_SHARED_PLATFORM_AND_GAME_ADAPTER_INTERFACE.md).
- [Randomness, finality and failure policy](./AUC_RANDOMNESS_FINALITY_AND_FAILURE_POLICY.md).
- [Atomic player stake ingress draft](./AUC_ATOMIC_PLAYER_STAKE_INGRESS_DRAFT.md).

## 7. Current verified boundary

The current Game Treasury contract remains a locked-balance shell with no integrated round ledger, exposure reservation, result finalization, settlement, payout, or reallocation-surplus implementation. A separate internal round-ledger library and test-only harness now exist, with seven lifecycle tests passing in GitHub Actions as part of a 53-test Hardhat suite. These tests exercise the library through an unrestricted test harness; they do not establish production authorization, custody, randomness, settlement or payout safety.

Until the decisions above are resolved and the implementation gates pass:
- no AUC wager may be accepted;
- no Game Treasury outflow may be enabled;
- no Player Protection liability or claim may be represented as live;
- no contract deployment, token transfer, live-game change, or Mainnet action is authorized.

This is an engineering readiness checklist, not an audit or legal review.

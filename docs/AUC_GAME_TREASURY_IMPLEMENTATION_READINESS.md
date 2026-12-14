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

## 2. Decisions still required before production round logic

| Decision | Why it blocks implementation | Required evidence / output |
|---|---|---|
| Stake custody and refund model | Determines what balance is actually liquid, who holds principal, and how failed/reorganized deposits are refunded. | A complete deposit, confirmation, refund and custody flow with exact on-chain source of truth. |
| Randomness and finality protocol | Without it, a caller or backend could choose the outcome or finalize too early. | Selected independently reviewable proof protocol, verifier, confirmation depth, timeout and reorg behavior. |
| Versioned paytable and maximum outflow | Exposure must cover the largest possible player-directed transfer, not expected payout. | Immutable game/paytable version, exact gross-versus-net definition, maximum outflow formula and boundary examples. |
| Round authorization model | Determines who may open, confirm stake, request proof and submit finalization without granting arbitrary payout authority. | Explicit role/capability matrix; no caller-supplied winning result, payout amount or recipient. |
| Operational buffer policy | The solvency equation cannot be safely evaluated without a defined protected buffer and controlled update rule. | Buffer amount/formula, who may propose changes, delay, event and pause behavior. |
| Void/refund policy | A timeout or provider failure must not erase a player's accepted stake or free reserved funds prematurely. | Published deterministic conditions, refund source, exact amount and terminal-state rules. |
| Fee and allocation arithmetic | The agreed 7% company / 93% player allocation and jackpot carve-out need an exact calculation order. | Fee bases, gross/net treatment, integer rounding, dust handling and worked examples. |

No values or providers are silently selected by this readiness document.

## 3. Implementation sequence after the decisions are frozen

1. **Round accounting core:** immutable round terms, unique IDs, state transitions, aggregate exposure and finalized-obligation counters. No randomness shortcut and no outbound transfer.
2. **Adversarial tests:** duplicate IDs, changed terms, concurrent reservations, exact liquidity boundary, one-base-unit overflow, invalid transitions, pause and fuzz/invariant tests.
3. **Proof and finality adapter:** implement only the selected reviewed protocol; prove that result and payout are derived from immutable terms.
4. **Atomic funding handoff:** fixed Game Treasury → Vault → Player Protection route; exact source decrease, Vault transit increase, destination increase, and Vault return to its original balance; all-or-nothing rollback.
5. **Player Protection liability and claim path:** unique liabilities, aggregate solvency, reservation/retry protection, and player-initiated claims with no founder approval for ordinary finalized claims.
6. **Independent review and testnet rehearsal:** full deployment rehearsal and verification before any production decision.

## 4. Non-negotiable invariants

- `G - R - O - B - P >= E` before accepting a new round with maximum exposure `E`.
- `R` equals the sum of maximum exposure for all open rounds.
- `O` equals finalized unpaid Game Treasury obligations not yet transferred to Player Protection.
- A round, stake, result, refund, settlement or liability cannot be counted or processed twice.
- A payout never exceeds the immutable maximum reserved for that round.
- The player's destination wallet is frozen before the round is accepted.
- A failed leg of the atomic handoff reverts every state and token-balance change.
- A timeout is not proof of transaction failure; canonical chain state must be reconciled before retry.
- Pausing new rounds never erases existing obligations or blocks already-funded player claims.

## 5. Related engineering documents

- [Master engineering checklist](./AUC_MASTER_ENGINEERING_CHECKLIST.md) — completed foundation, immediate work, unresolved decisions, later implementation and launch gates.
- [Round accounting core specification](./AUC_GAME_TREASURY_ROUND_ACCOUNTING_CORE_SPEC.md) — proposed exposure/obligation model, state transitions, invariants and test plan.

## 6. Current verified boundary

The current Game Treasury contract is a locked-balance shell. It has no round ledger, exposure reservation, result finalization, settlement, payout, or reallocation-surplus implementation. The current test directory contains segment, fixed-supply token, and Vault suites; there is not yet a dedicated Game Treasury round-accounting suite.

Until the decisions above are resolved and the implementation gates pass:
- no AUC wager may be accepted;
- no Game Treasury outflow may be enabled;
- no Player Protection liability or claim may be represented as live;
- no contract deployment, token transfer, live-game change, or Mainnet action is authorized.

This is an engineering readiness checklist, not an audit or legal review.

# AUREON Emergency Pause and Recovery Matrix

Status: **CONTROL SPECIFICATION — NO GLOBAL PAUSE CONTROLLER IS IMPLEMENTED**

The existing Treasury Vault pause stops new Vault release requests and execution only. It does not automatically pause game wagers, claim authorization, jackpot campaigns, backend settlement, or any future contract. This document defines the required system-wide behavior before real AUC operations.

## 1. Pause domains

Use explicit, independently observable pause domains rather than one ambiguous global boolean:

1. **New game activity** — stop accepting new AUC wagers and opening new rounds.
2. **Game settlement** — pause only when settlement integrity or proof validation is unsafe. Existing accepted rounds must remain tracked and resolve under their published refund/void rules; never erase their exposure reservations.
3. **Player claims** — pause new claim authorization only for a specific security reason. A pause must not erase finalized liabilities, reservations or submitted transactions. Whether already-authorized claims remain executable must be explicitly defined in the contract and incident policy; never silently confiscate or redirect them.
4. **Jackpot awards** — stop new campaign activation and new award approvals when proof, funding or reviewer integrity is in doubt. Preserve existing evidence and claims.
5. **Vault releases** — use the Vault's own pause for new requests and executions. This does not substitute for pausing other domains.
6. **Company withdrawals** — pause new company withdrawal proposals when accounting reconciliation or ownership security is in doubt; preserve the audit history and existing request state.
7. **Backend signing** — disable the affected signer/key immediately on compromise suspicion, while retaining records for all issued authorizations.

Each domain must expose its own status, reason, activation time, actor and incident/reference ID.

## 2. Safe default behavior

When a critical invariant fails, default to:
- reject new AUC wagers before accepting player funds;
- stop new Vault releases and new company withdrawals;
- stop new jackpot campaign activation and award approvals if jackpot proof/funding is affected;
- stop issuing new player claim signatures if the claim signer or liability ledger is affected;
- preserve finalized player liabilities, open-round records, reservations, submitted transactions and evidence;
- continue read-only balance/history access and reconciliation;
- do not automatically move funds between segments;
- do not mark a payout paid until its chain receipt and finality are verified.

A pause must not be used to avoid paying a valid finalized claim. If execution of an already-authorized claim is paused for a genuine exploit or key compromise, the reason, scope, review owner and recovery condition must be recorded and independently reviewed.

## 3. Trigger conditions

At minimum, pause the affected domain on:
- mismatch between on-chain balance and reconciled ledger;
- Player Protection underfunding or liability coverage breach;
- Game Treasury inability to reserve worst-case exposure;
- randomness proof/provider integrity failure or unresolved timeout behavior;
- duplicate settlement, claim ID or nonce anomaly;
- unexpected token movement or contract configuration mismatch;
- signer key compromise, unexplained signing activity or invalid signature;
- chain reorganization beyond the defined finality policy;
- failed invariant, unexpected revert pattern or confirmed contract exploit;
- campaign earmark or jackpot aggregate cap mismatch.

The response must be proportional: a jackpot proof incident need not automatically block unrelated read-only functions, but a shared signer compromise may require stopping every flow that depends on that signer.

## 4. Authorization and observability

Every pause/resume action must record:
- domain and exact scope;
- actor and authorization method;
- timestamp and chain/contract where applicable;
- reason code and incident ID;
- affected open rounds, reservations, claims and campaigns;
- recovery checks required before resume.

A UI action is not proof that an on-chain pause succeeded. The interface must distinguish requested, submitted, confirmed and finalized states. On-chain pause events and backend incident records must be reconciled.

No browser-only pause flag is a security control. Critical enforcement must live in the relevant contract and trusted backend path.

## 5. Recovery procedure

A domain may resume only after:
1. incident scope and root cause are documented;
2. compromised credentials/signers are revoked or rotated where relevant;
3. on-chain balances, contract addresses, roles and configuration are independently checked;
4. all open rounds, pending claims, reservations and transactions are reconciled;
5. solvency and exposure invariants pass;
6. the fix is tested against the incident scenario and regression suite;
7. the authorized owner/reviewer records the resume decision.

Resume must not rewrite old results, claims, paytables or campaign rules. Any correction is a linked compensating record. If a safe resolution cannot be demonstrated, keep the affected domain paused.

## 6. Required tests

- Vault pause does not falsely display game or claim domains as paused.
- New wagers are rejected while the game domain is paused.
- Open rounds retain reservations and follow defined settlement/refund rules.
- Player liabilities and claim records survive pause/resume.
- A paused claim signer cannot issue new signatures.
- Jackpot pause preserves evidence, earmarks and existing claim state.
- Company withdrawal pause cannot alter Player Protection or Jackpot balances.
- Unauthorized actors cannot pause/resume privileged contract domains.
- Resume is blocked until required reconciliation and solvency checks pass.
- UI status follows confirmed chain/backend state, not optimistic click state.

## 7. Current implementation boundary

The Vault has its own pause for Vault requests/execution. Segment shells do not yet implement pause controls, claims or payouts. The current game remains DEMO_AUC-only and has no AUC wager path. This document is a required integration design, not a claim that a global emergency controller exists.

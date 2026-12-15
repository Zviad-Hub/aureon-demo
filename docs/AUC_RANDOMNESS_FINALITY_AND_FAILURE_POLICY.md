# AUREON AUC — Randomness, Finality and Failure Policy

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **PROTOCOL SELECTION SPECIFICATION — NO PROVIDER SELECTED, NO VERIFIER IMPLEMENTED**

## 1. Objective and security boundary

A game outcome must be derived from an independently verifiable random value and immutable round terms. Neither the browser, backend, founder, transaction relayer nor ordinary contract caller may choose winning symbols, reel stops, result or payout.

Randomness, stake custody, game math, treasury exposure and payout funding are separate controls. Passing one does not imply the others are safe.

This document defines selection criteria and failure behavior. It does not select or fund a provider, deploy a verifier, enable wagering, or authorize a production change.

## 2. Required round-bound randomness context

Before stake acceptance, freeze and bind at minimum:

- chain ID and Game Treasury address;
- unique round ID and one-time nonce;
- player reference and immutable payout wallet snapshot;
- game ID, game version and paytable/configuration hash;
- randomness protocol ID and verifier version;
- stake amount and maximum player-outflow exposure;
- request deadline and the policy version governing timeout/refund;
- any domain separator or request commitment required by the chosen provider.

The randomness request must be unique to the round. A result from one round or game must never be replayable for another.

## 3. Candidate protocol families

No provider is selected in this document. Evaluate candidates against the following requirements:

| Candidate family | Strengths | Main risks / questions |
|---|---|---|
| Verifiable Random Function (VRF) | Proof can be checked on-chain; request/result lifecycle can be tied to a round | Provider availability, callback gas, subscription funding, confirmation setting, request timeout, reorg behavior, provider trust assumptions and supported network |
| Commit-reveal | Can reduce reliance on a single randomness provider; commitments can be verified | Withholding/griefing, reveal deadlines, player/operator collusion, liveness incentives, fallback entropy and refund rules |
| Public randomness beacon | Publicly auditable outputs and potentially independent source | On-chain proof/verifier availability, beacon timing, source finality, manipulation resistance and transaction ordering |
| Block-derived entropy alone | Simple to obtain | Generally unsuitable as the sole high-value game entropy source because validators/builders and transaction ordering can influence or selectively expose block data |

A simple hash of block timestamp, block hash, transaction hash, player wallet or backend-generated seed is not an acceptable substitute for an independently reviewed randomness protocol.

## 4. Provider selection scorecard

Before selecting a provider, record evidence for every item:

1. Official supported-network documentation and exact Sepolia support.
2. Public verifier contract address and verified source, or a reviewable verifier implementation.
3. Proof format and deterministic verification behavior.
4. Request uniqueness and replay protection.
5. Request fee, subscription/pre-funding requirements and operational monitoring.
6. Callback gas requirements and maximum supported payload.
7. Minimum confirmations and documented reorganization behavior.
8. Timeout, cancellation and refund semantics; whether a request can return no result.
9. Provider outage and migration plan without changing already-open round terms.
10. Independent audit history and known limitations.
11. Whether the provider's terms and service are compatible with the intended deployment and jurisdiction.
12. Cost per round at realistic volume and who funds that cost.

Do not infer current network support, pricing or verifier addresses from old examples. Verify against current official provider documentation at the time of implementation.

## 5. Request and fulfillment lifecycle

Suggested logical states:

- `NOT_REQUESTED`
- `REQUEST_SUBMITTED`
- `REQUEST_CONFIRMED`
- `PROOF_AVAILABLE`
- `PROOF_VERIFIED`
- `RESULT_FINALIZED`
- `TIMED_OUT`
- `DISPUTED`
- `VOID_REFUND_DUE`
- `REFUNDED`

The final implementation may use fewer states, but it must preserve the following semantics:

- A request is created only for an existing round with frozen terms and reserved maximum exposure.
- A request ID is bound one-to-one to the round and protocol version.
- A provider callback is evidence, not authority to choose a payout.
- Proof verification and deterministic outcome evaluation occur before result finalization.
- Duplicate callbacks, duplicate proof submissions and stale requests are rejected idempotently.
- The same random value cannot be consumed by multiple rounds.
- Exposure is not released until the result is final under the selected protocol's confirmation/reorg policy.
- No payout liability is created before proof verification and deterministic payout calculation.

## 6. Deterministic outcome derivation

The verifier must not accept caller-supplied winning symbols, reel stops, paytable result or payable amount as authoritative.

Instead:
1. Verify the provider proof / beacon evidence.
2. Derive a domain-separated random value using the round ID, chain ID, contract address, protocol version and verified entropy according to a reviewed algorithm.
3. Map the random value to valid reel stops without modulo bias, or use a documented rejection-sampling method.
4. Construct the exact 5×3 window from immutable reel strips and stop rules.
5. Evaluate the frozen paytable using the approved deterministic evaluator.
6. Compute the exact player payable in integer AUC base units.
7. Enforce payable amount <= the round's reserved maximum outflow.
8. Store the proof reference, configuration hash, result digest and exact payable amount.

The derivation algorithm and test vectors must be identical across contract-side verifier and any independent off-chain audit implementation.

## 7. Finality, reorganization and timeout policy

Before implementation, define:
- provider request finality;
- chain confirmation depth for stake custody;
- proof callback confirmation/reorg assumptions;
- when a result is irreversible;
- how canonical chain state is reconciled after RPC disagreement;
- how long a request may remain pending;
- whether provider failure can be retried, and how retry IDs are derived;
- the exact deterministic condition that permits a void/refund;
- the source and amount of any refund.

A client timeout, HTTP error, missing websocket event or relayer timeout is not proof that the transaction failed. Always reconcile by canonical chain state and unique request/round ID before retrying.

A provider outage must not permit an operator to choose a result. If no valid proof can be obtained by the published deadline, the round follows a precommitted void/refund policy; it must not silently become a loss or free the player's principal.

## 8. Pause and recovery

- Pause new round creation and new stake ingress when the randomness service is unhealthy.
- Preserve all open round records, exposure and principal liabilities.
- Do not disable claims for already-funded Player Protection liabilities merely because new rounds are paused.
- A protocol migration applies only to newly opened rounds; existing rounds retain their frozen protocol version.
- Recovery requires canonical state reconciliation and explicit events; never overwrite an unresolved request with a new random seed.
- Disputed rounds retain funds and exposure reservations until the published resolution rule completes.

## 9. Required tests

### Proof correctness
- Valid proof accepted only for the exact request, round and protocol version.
- Invalid, malformed, altered, wrong-chain, wrong-contract and wrong-domain proofs rejected.
- Duplicate and stale proof/callback rejected.
- Proof from one round cannot finalize another.
- Caller-supplied result, symbols, reel stops or payout are ignored/rejected.

### Entropy mapping and game math
- Domain separation changes output across chain, contract, round and protocol version.
- Uniform mapping tests and rejection-sampling edge cases.
- Deterministic test vectors match independent evaluator.
- Every possible outcome remains within frozen maximum outflow.
- No integer overflow, truncation or modulo-bias shortcut.

### Liveness and failure
- Provider outage, missing callback, delayed proof, callback revert and insufficient callback gas.
- Reorg before and after the defined finality threshold.
- RPC disagreement and transaction timeout reconciliation.
- Retry cannot create a second payable result.
- Timeout leads only to the predeclared refund/dispute path.
- Pause preserves principal, exposure and funded claims.

### Adversarial and economic
- Malicious caller cannot front-run or substitute request data.
- Operator/relayer cannot select entropy or payout.
- Provider cannot replay one proof for multiple rounds.
- Fuzz request order, callbacks and round interleavings.
- Measure provider cost and gas against realistic throughput.

## 10. Implementation gate

1. Compare current official provider documentation and Sepolia support.
2. Complete the scorecard with costs, verifier addresses, proof format and finality.
3. Select one protocol and document the threat model.
4. Freeze timeout, refund, reorg and outage policy.
5. Implement a narrow verifier adapter with no arbitrary outcome input.
6. Add adversarial, invariant and fork-based tests.
7. Run a Sepolia-only rehearsal with test assets.
8. Obtain independent security review before any real-value use.

Until these gates pass, the current round ledger remains a transfer-free prototype and no AUC round may be accepted.

## 11. Current verified boundary

No randomness provider has been selected or funded by this work. No verifier or randomness callback is implemented in the production Game Treasury. No AUC contract has been deployed. This document does not alter the live DEMO_AUC game.

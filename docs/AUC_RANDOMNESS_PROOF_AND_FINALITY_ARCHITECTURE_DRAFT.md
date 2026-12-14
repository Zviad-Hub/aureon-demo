# AUC — Randomness Proof and Round Finality Architecture Draft

Status: **TECHNICAL DESIGN ONLY — PROVIDER NOT SELECTED — NOT IMPLEMENTED OR AUDITED**

This draft defines security requirements for unpredictable, verifiable game outcomes. It does not enable wagering, select a final provider, fund an oracle subscription, deploy contracts or transfer assets.

## 1. Security objective

For each accepted round, the outcome must be:
- unpredictable to the player, backend, game operator and contract owner before the randomness request is fulfilled;
- verifiable by the on-chain consumer contract;
- bound to exactly one immutable round, player, stake, game version and paytable version;
- deterministic once the verified random word is accepted;
- impossible to reroll, replace, selectively discard or manually override after the outcome is known.

The browser may animate reels and display the result, but it must never choose or authenticate the result. The backend may relay transactions and reconcile events, but it must never supply the winning symbols or payout.

## 2. Candidate provider: Chainlink VRF v2.5

The official Chainlink documentation describes VRF v2.5 as a request-and-receive system: the consumer requests randomness, the VRF service returns random words with a cryptographic proof, and the on-chain Coordinator verifies the proof before calling the consumer callback.

Official references:
- VRF v2.5 getting started: https://docs.chain.link/vrf/v2-5/getting-started
- Subscription method: https://docs.chain.link/vrf/v2-5/overview/subscription
- Direct funding method: https://docs.chain.link/vrf/v2-5/overview/direct-funding
- Supported networks: https://docs.chain.link/vrf/v2-5/supported-networks

### Sepolia reference configuration (verify again at implementation time)

The official supported-networks page currently lists the following Ethereum Sepolia subscription configuration:
- Coordinator: `0x9DdfaCa8183c41ad55329BdeeD9F6A8d53168B1B`
- LINK token: `0x779877A7B0D9E8603169DdbD7836e478b4624789`
- 500 gwei key hash: `0x787d74caea10b2b357790d5b5247c2f63d1d91572a9846f780606e4d953677ae`
- Minimum request confirmations: 3
- Maximum request confirmations: 200
- Maximum random values per subscription request: 500
- Subscription can be funded with LINK or native Sepolia ETH.

These are reference values, not deployment instructions. The Coordinator configuration and official page must be rechecked immediately before any test deployment because network parameters can change.

## 3. Subscription versus direct funding

| Method | How it works | AUREON implications |
|---|---|---|
| VRF v2.5 subscription | Consumer contracts are approved to spend from a pre-funded subscription; cost is charged after fulfillment. | Candidate for frequent game rounds and multiple approved game consumers; requires subscription balance monitoring and tightly controlled consumer allowlist. |
| VRF v2.5 direct funding | Each consumer request pays through the wrapper at request time. | Simpler for occasional one-off requests, but higher overhead and careful per-request cost estimation; not the obvious default for frequent spins. |

**Preliminary engineering preference, not final selection:** evaluate VRF v2.5 subscription first for AUREON's expected repeated rounds. Do not create or fund a subscription yet. The subscription owner and consumer allowlist permissions must be documented, monitored and protected. The founder's personal wallet should not become an outcome-signing authority.

## 4. Required round/request binding

Before requesting randomness, the Game Treasury must freeze and store:
- unique `roundId` and unique `requestId`;
- player reference and frozen player wallet;
- chain ID, fixed Game Treasury address and AUC token address;
- exact stake and custody confirmation reference;
- game rules version, reel-layout version and paytable version;
- immutable maximum player outflow reserved for the round;
- randomness protocol/provider version;
- request block number and timestamp;
- request status and finality policy.

The request-to-round mapping must be one-to-one. Unknown request IDs, duplicate callbacks and callbacks for terminal rounds must be rejected or safely ignored without changing financial state.

## 5. Safe lifecycle

1. **ROUND_FROZEN:** all round terms and maximum exposure are committed before randomness is requested.
2. **STAKE_CONFIRMED:** exact on-chain stake custody is verified; no client/backend assertion is sufficient.
3. **RANDOMNESS_REQUESTED:** the contract requests VRF and records the returned request ID against this exact round.
4. **RANDOMNESS_PROVEN:** the trusted VRF Coordinator verifies the proof and invokes the consumer callback.
5. **RANDOMNESS_STORED:** callback stores the random word and marks it received. Callback does minimal work and must not make external calls or attempt settlement.
6. **RESULT_DERIVED:** a separate deterministic function derives reel stops and symbols from the stored word plus frozen round/version data.
7. **RESULT_FINALIZED:** result and exact payable amount are committed once, bounded by frozen maximum exposure.
8. **SETTLEMENT_FUNDED / LOSS_FINALIZED / VOID_REFUND:** the appropriate financial transition follows the separate custody, refund and atomic funding policies.

A keeper or player may be allowed to call deterministic derivation/finalization after randomness is stored. The caller must not provide a result, payout, reel stop or recipient.

## 6. Callback and anti-reroll rules

- The VRF callback must only authenticate its caller through the VRF consumer base, check request mapping/state, store returned words and emit an event.
- Keep callback gas small and predictable. Do not perform token transfers, jackpot calculations, player claims or complex game settlement inside the callback.
- A callback failure is not permission to invent a replacement random value. Design storage and gas limits so the callback is highly unlikely to revert; test worst-case callback gas.
- Never expose an owner/admin function to set, replace, delete or override a random word or finalized result.
- Never allow a second randomness request for the same round after the first request has been accepted.
- Never allow a player, backend or owner to cancel a pending request and retry after learning or suspecting the outcome.
- Never treat a timeout as permission to choose a new seed. Timeout/void/refund policy must be explicit, objective, and must not create selective-abort advantage.
- Duplicate fulfillments and replayed request IDs must not create another result or payout.
- A request must not be reused across rounds, games, chains or protocol versions.

## 7. Deterministic game mapping

The verified random word is not itself a payout. A frozen, versioned algorithm maps it to the game's random choices.

For a 5-reel slot:
- Each reel's stop count and symbol strip are immutable under the selected game version.
- The derivation includes domain separation, such as chain ID, contract address, round ID, game version and reel index.
- The same stored random word and same frozen version must always produce exactly the same reel stops and symbols.
- Do not use browser-side random numbers, timestamps, block timestamps, player address hashes or backend PRNG output as substitute entropy.
- Do not let the caller choose the mapping version after seeing the random word.
- Analyze modulo bias. If a bounded-integer mapping uses modulo, document and quantify bias; prefer a reviewed rejection-sampling method where appropriate. Any extra sampling must remain deterministic from the same verified word and must not trigger a new oracle request.
- Paytable evaluation must be pure/deterministic and use the immutable version recorded before the request.
- Result-derived payout must never exceed the round's frozen maximum player outflow.

The exact AUREON reel strips, paytable, symbol odds, wild/joker rules and payout calculation remain separate open game-math decisions.

## 8. Finality, reorgs and monitoring

- Distinguish VRF request confirmations from the application's own chain-finality policy; they solve related but different risks.
- Do not mark a round financially final solely because the UI saw a callback event.
- Reconcile the canonical chain state and the expected Coordinator fulfillment event before off-chain systems display a final status.
- Store chain ID, block number, block hash and transaction hash for request and fulfillment observations.
- Handle reorganizations by rebuilding status from canonical on-chain state; backend event rows are not authoritative.
- Monitor pending request age, subscription balance, fulfillment failures, callback gas use, Coordinator changes and consumer allowlist changes.
- Alert and pause new round openings if the VRF subscription is underfunded or the configured Coordinator/provider is unavailable.
- Existing pending requests must not be silently dropped when new rounds are paused.

## 9. Failure and timeout policy — unresolved

Before implementation, specify:
- maximum pending duration and how it is measured;
- whether a delayed request remains open indefinitely or enters a restricted review state;
- objective evidence required to declare a request permanently unfulfillable;
- who may pause new rounds and whether pause can affect already-requested rounds;
- how a void/refund is funded without using another player's principal;
- how to prevent a malicious operator from intentionally causing timeouts to avoid unfavorable results;
- reorg depth and when a request/fulfillment is considered canonical;
- recovery behavior if callback gas is insufficient or the consumer contract is paused.

No timeout, pause or provider incident may give an operator discretion to reroll a known or potentially known result.

## 10. Alternative: commit-reveal

A commit-reveal design can combine a secret committed before a round with a later reveal, but it introduces a reveal party and withholding/griefing risk. If the revealer withholds the secret after seeing or influencing the state, the system needs a carefully designed fallback that does not let that party choose whether an unfavorable result is discarded.

It is not selected as the primary design. A backend-only commit/reveal secret is not sufficient for AUREON because it creates an operator-controlled availability and fairness dependency. Any hybrid must be independently specified and tested.

## 11. Required tests and invariants

- Only the configured VRF Coordinator can invoke the callback.
- Unknown request ID, wrong round, duplicate callback and duplicate finalization cannot change state.
- A round cannot request randomness twice.
- No result can be finalized before a verified random word is stored.
- Same random word + same frozen round/version always yields the same result.
- Different round IDs are domain-separated.
- No caller can supply or override symbols, stops, payout, wallet or paytable version.
- Payout is always at or below reserved maximum outflow.
- Callback never transfers tokens or makes untrusted external calls.
- Callback gas worst case remains within configured limit.
- Pause blocks new requests but cannot erase or replace pending requests.
- Underfunded subscription prevents new round acceptance before stake custody, or the round follows a fully funded objective refund path.
- Reorg/replay simulation cannot create a second result or claim.
- Fuzz distribution and bounded-sampling tests verify no unintended bias beyond a documented bound.
- Adversarial tests cover delayed fulfillment, malicious keeper, malicious backend, malicious player and owner pause attempts.

## 12. Decision gate

Do not implement the VRF adapter until:
1. provider and v2.5 funding mode are explicitly selected;
2. Sepolia Coordinator, key hash, confirmations, callback gas and subscription consumer permissions are verified from current official configuration;
3. pending-request timeout, pause and refund rules are frozen;
4. immutable reel strips/paytable and max exposure are defined;
5. callback failure, reorg, duplicate request and anti-reroll tests are designed.

**Current status:** architecture draft only. No provider subscription was created or funded; no VRF request was sent; no contract code, wallet, AUC balance, live demo or deployment was changed.

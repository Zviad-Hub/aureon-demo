# AUREON randomness verification — VRF v2.5 integration design

Status: VRF v2.5 consumer foundation implemented and locally tested. No live subscription, deployed consumer, or production randomness authority is configured.

## Decision

Use Chainlink VRF v2.5 subscription mode for the first Sepolia integration. Do not build on VRF v1 or v2. Chainlink documents v2.5 as the current path and states that v1/v2 shut down in November 2026. The v2.5 coordinator verifies the cryptographic proof on-chain before it calls the consumer callback.

Official references:
- Getting started: https://docs.chain.link/vrf/v2-5/getting-started
- Subscription flow: https://docs.chain.link/vrf/v2-5/overview/subscription
- Supported networks: https://docs.chain.link/vrf/v2-5/supported-networks

## Intended trust boundary

The existing `AureonGameRoundController.randomnessVerifiers` role is only an authorization gate. It does not verify a VRF proof. The production integration must grant this role only to one dedicated VRF consumer contract, never to a human EOA or game operator.

The VRF coordinator verifies the proof. The AUREON consumer must then bind the verified random word to exactly one previously requested, stake-confirmed round and call the Controller with the derived seed. No admin-set seed, alternate randomness source, retry with a new seed, or caller-supplied outcome is permitted.

## Request lifecycle

1. A round is opened and the exact stake is received through the configured Vault. The Controller status must be `STAKE_CONFIRMED` (enum value 2).
2. The VRF consumer reads the round terms and adapter snapshot from the Controller. It rejects a round unless its status is `STAKE_CONFIRMED` (2), and rejects any round that already has a VRF request. The Controller remains responsible for validating the round's required player, wallet and stake fields.
3. The consumer calculates a commitment over chain ID, consumer address, round ID, player reference, frozen wallet, stake, game ID/version, adapter address/code hash, rules hash and configuration hash. It records the commitment and round-to-request mapping before returning from the request transaction.
4. The consumer requests exactly one random word from the configured VRF v2.5 subscription. Coordinator, key hash, subscription ID, callback gas limit and confirmation count must be network-specific deployment configuration, checked against Chainlink's supported-network page. Sepolia's documented minimum request confirmation is 3; AUREON's initial test profile should use at least 12 unless current coordinator limits or a reviewed operational decision require otherwise.
5. `fulfillRandomWords` accepts callbacks only through `VRFConsumerBaseV2Plus`. It verifies the request ID is known, not already fulfilled, and still bound to the same round commitment. It stores the word and emits an event. It should do minimal work and must not call the game adapter or Controller inside the oracle callback.
6. A permissionless `finalizeFromVrf(requestId)` reads the stored word, derives a nonzero seed bound to the request ID, round ID and commitment, and calls `Controller.finalizeRound(roundId, seed)`. The consumer is the only Controller randomness verifier. The seed is marked consumed only after the Controller call succeeds; a failed finalization can be retried with the same stored word, never a replacement word.
7. The Controller resolves the same pinned adapter/configuration and freezes the deterministic outcome and exact payable amount. Existing atomic settlement funding then handles a positive payable.

## Required invariants and tests

- Only a stake-confirmed round can request randomness.
- At most one request exists per round; a request ID maps to exactly one round.
- Unknown, duplicate, mismatched, replayed or late callbacks cannot alter another round.
- Only the configured VRF coordinator can reach the callback (enforced by Chainlink base contract).
- Callback stores the word only; it cannot move funds, choose a recipient, set a payout, or bypass the Controller.
- Anyone may trigger finalization after fulfillment, but only the consumer can call the Controller verifier-only method.
- Failed adapter/controller finalization preserves the same word and allows only an idempotent retry; no new randomness request is possible for that round.
- A request that never fulfills remains unresolved. Do not silently substitute blockhash, owner-provided randomness, a new VRF request, or a manual result.
- Pausing new requests must not erase or mutate pending requests or fulfilled words.
- Tests must cover callback spoofing, unknown request IDs, duplicate callback, request replay, round/request cross-wiring, changed round terms, failed finalization retry, and two concurrent requests fulfilled/finalized out of order.

## Implemented foundation (2026-12-14)

The first consumer implementation now exists in `contracts/AureonVrfRandomnessConsumer.sol` and uses the Chainlink-maintained VRF v2.5 consumer base and request library. The project pins `@chainlink/contracts` to the stable `2.0.0` package release. The v2.5 request asks for exactly one random word and binds the request to the full frozen Controller round snapshot.

Implemented behavior:
- Only a `STAKE_CONFIRMED` round can request randomness.
- A round can have only one request; request IDs and round IDs are stored in both directions.
- The commitment binds chain ID, consumer, player reference/wallet, stake, protocol hash, game/version, adapter address/code hash, rules hash, configuration hash and maximum reserved outflow.
- The coordinator callback only stores the single random word and emits an event; it does not call the Controller or move funds.
- Unknown, malformed-length and duplicate callbacks are ignored and logged.
- Anyone may trigger finalization, but the consumer derives the seed from the stored word and frozen commitment before calling Controller.
- If Controller finalization reverts, the word remains stored and the same request can be retried; another request for that round is not allowed.
- Tests cover request gating, spoofed callback rejection, unknown/duplicate callback handling, two concurrent rounds fulfilled/finalized out of order, same-word retry after a Controller rejection, and the inherited coordinator migration authority.
- The full Controller + Game Treasury + real Vault + Player Protection end-to-end settlement test now routes both concurrent round results through the VRF consumer (using the local mock coordinator), then funds and pays both independently bound claims.

Automated verification: GitHub Actions contract checks and foundation checks both passed; the Hardhat suite reports 119 passing tests.

## Important owner trust boundary

The inherited Chainlink `VRFConsumerBaseV2Plus` exposes `setCoordinator`, callable by the consumer owner or the current coordinator. This is a deliberate migration mechanism. The new regression test confirms that an unrelated account is rejected and the owner can change the coordinator. Because callback authorization follows the currently configured coordinator, a compromised or malicious owner could point it at a contract that fabricates callback words. This is a critical trust boundary, not a minor admin setting. Before real-value use, the owner key must be protected and the coordinator-migration policy independently reviewed. The user's current preference is a single founder wallet; this does not remove the risk of that key being compromised. No coordinator migration has been performed.

## What the tests do not prove

The local `MockVRFCoordinatorV2Plus` is only a test double. It does not generate or cryptographically verify VRF proofs. These tests prove AUREON's request binding and state handling around the coordinator interface, not Chainlink's live oracle operation. A Sepolia subscription, consumer authorization, live request, on-chain proof verification, callback and finalization still need a separate testnet exercise. No subscription was created or funded, no contract was deployed, and no live randomness request was sent.

## Outstanding policy gate

VRF does not decide what happens when a request never fulfills, a chain reorganization affects the request transaction, or a round remains unresolved for an extended period. A separately reviewed timeout/dispute/refund policy is required before real-value play. The user's earlier 12-confirmation preference for Sepolia deposits is not itself a complete game randomness or dispute policy.

## Not yet done

The consumer foundation and pinned Chainlink dependency are implemented and locally tested. This document does not mean a subscription was created/funded, a consumer deployed/approved, or any randomness proof tested on Sepolia. Those are separate implementation and user-authorized network steps.

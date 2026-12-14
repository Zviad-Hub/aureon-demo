# AUREON shared game integration standard

Status: architecture standard for every current and future game. This document is a reusable integration contract, not production approval. The current controller/adapter path is a Sepolia-stage scaffold and still has separate custody, principal-policy, fee-policy, randomness and security-review release gates.

## Non-negotiable architecture rule

AUREON has one shared platform core. A new game must plug into that core; it must not create a parallel copy of token custody, player balances, stake accounting, treasury, payout, player protection, randomness, emergency controls, or withdrawal logic.

The five existing game experiences and every later game follow this same onboarding path. Work already completed in the shared core is reused. Only genuinely game-specific logic is implemented per game.

## Shared once, reused by every game

The platform layer owns and maintains:

- AUC token and fixed-supply rules.
- Treasury Vault, segment budgets and controlled fund movement.
- Game Treasury liquidity and protected-principal accounting.
- Round Controller, round lifecycle and exposure reservation.
- Chainlink VRF request/fulfillment/finalization path.
- Player Protection reserve and wallet-bound claims.
- Shared pause/incident controls and operational evidence.
- Shared fee/accounting engine once the fee policy is formally frozen.
- Common events, monitoring, reconciliation and security regression suite.

A game adapter must never custody AUC, transfer tokens, create player claims, select a payout recipient, request a second source of randomness, or implement its own balance/withdrawal system.

## What each new game supplies

Each game contributes only a versioned, game-specific package. New adapters should inherit `contracts/AureonGameAdapterBase.sol`, which supplies immutable identity metadata and exact canonical-configuration validation; the adapter then implements only its game-specific exposure and outcome functions:

1. Stable `gameId` and increasing `gameVersion`.
2. Immutable rules/paytable and `rulesHash`.
3. Canonical configuration schema and `configurationHash`.
4. `validateRoundConfig(config)` implementation.
5. Conservative `maximumPlayerOutflow(stake, config)` calculation.
6. Deterministic `deriveOutcome(roundId, verifiedRandomness, frozenConfig)` implementation.
7. Game-specific UI/assets and client-side presentation, kept separate from financial authority.
8. Tests proving all possible outcomes fit inside the declared exposure bound.

The adapter conforms to `contracts/interfaces/IAureonGameAdapter.sol`. The shared Controller resolves the registered version, validates and freezes the configuration, and reserves the maximum player outflow before stake acceptance. Verified randomness is supplied by the shared VRF path. The game cannot choose the seed, recipient or payout destination.

## Standard onboarding pipeline

Every game follows the same checklist:

1. **Rules freeze:** document paylines/combinations, symbol weights, bonus/retrigger rules, jackpot conditions, max win, integer arithmetic and edge cases.
2. **Canonical config:** define a deterministic encoding; reject malformed, ambiguous, oversized or unsupported configurations. Hash the exact frozen bytes. Inherit the shared base's `_isCanonicalConfig` guard rather than duplicating metadata/config-hash checks.
3. **Adapter implementation:** implement the shared interface only. No token calls, custody, external evaluator calls, mutable rules, proxy/delegatecall routing or privileged outcome override.
4. **Exposure proof:** independently derive a conservative maximum outflow for every supported configuration and stake. Prove `exactPlayerPayable <= maximumPlayerOutflow` for every possible result; reject overflow and under-reserved cases.
5. **Determinism proof:** identical round ID, verified randomness and frozen configuration must always produce identical output. No block timestamp, caller identity, mutable storage, external price feed or other mutable external state may affect the result.
6. **Common regression suite:** run the shared adapter, registry, VRF, concurrent-round, zero-payable, payout-backing, principal-conservation, pause and player-claim tests, plus game-specific exhaustive/property tests.
7. **Immutable release artifact:** deploy a direct non-proxy adapter version; verify source, compiler settings, linked libraries, constructor immutables and runtime bytecode. Record source commit and all hashes.
8. **Registry onboarding:** register the new immutable version through the shared registry after review. Never overwrite an old version; a rules change means a new version.
9. **Integration rehearsal:** run the full round from frozen terms through shared VRF and shared settlement on a test network. Reconcile every token and liability delta.
10. **Release gate:** require independent review and explicit release approval before real-value use.

## Adding or changing a game must not require

- A new token contract or a new player balance system.
- A new Treasury, player-protection reserve, withdrawal queue or payout contract.
- A separate randomness provider or game-specific seed source.
- A separate emergency pause implementation.
- Copying shared financial/security code into a game folder.
- Editing shared contracts just to add a new game's symbols or paytable.

A shared-core change is justified only when the platform itself needs a reviewed capability that benefits all games. It must be implemented once, regression-tested against all existing adapters, and versioned through the platform release process.

## Compatibility and versioning

- Adapter versions are append-only. A new rule set, paytable, configuration interpretation or outcome algorithm gets a new version.
- A round permanently binds to its game ID/version, adapter address/code hash, rules hash, configuration hash and frozen round terms.
- Existing rounds continue using their original version; registering a new version must not change old rounds.
- Frontend labels or art can change independently only when they do not alter game rules or payout semantics. Any rules-affecting change requires a new adapter version.
- No proxy, beacon, diamond, clone or delegatecall adapter is accepted under the immutable-adapter release gate. A code hash alone does not prove implementation immutability.

## Current implementation boundary

The repository already contains the shared interface `IAureonGameAdapter`, reusable `AureonGameAdapterBase`, append-only `AureonGameAdapterRegistry`, and a Controller scaffold that resolves versioned adapters and reserves declared maximum player outflow. Regression tests also demonstrate why proxy adapters are rejected.

This is not yet a claim that all five game experiences are integrated. The current Controller explicitly remains a scaffold; custody/VRF/settlement integrations and policy gates must be completed and reviewed before any real-value play. No game-specific adapter is approved for production by this standard.

## Definition of done for each game

A game is “integrated” only when its immutable adapter is registered, all common and game-specific tests pass, the maximum-outflow proof is independently checked, its full shared settlement path is rehearsed, and the release evidence is recorded. A frontend screen or a successful local spin alone does not count as financial integration.


## 7. One-command shared integration regression suite

Run `npm run test:game-integration` before registering or releasing any new game adapter. This command executes the same shared contract-level suite for every game integration:

1. `AureonGameAdapterBase.test.js` — immutable game metadata and canonical config validation.
2. `AureonGameAdapterRegistry.test.js` — append-only version registration, identity pinning and proxy-upgrade negative test.
3. `AureonGameRoundController.test.js` — authorization, exposure reservation, emergency pause and round-state rules.
4. `AureonVrfRandomnessConsumer.test.js` — request binding, callback restrictions, replay protection and retry behavior.
5. `AureonGameTreasuryPrincipal.test.js` — exact stake custody, protected principal backing and no-sweep guarantees.
6. `AureonSettlementEndToEnd.test.js` — real shared Controller/Vault/Treasury/Player Protection path, concurrent rounds, player claims and zero-payable outcome.

The suite is shared infrastructure, not a replacement for each game's own math tests. Every game must additionally supply deterministic test vectors for its paytable, probability model, maximum-outflow calculation, boundary cases and malformed configuration. A green shared suite does not certify game fairness, RTP, legal compliance or live VRF operation.

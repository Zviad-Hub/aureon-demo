# AUREON AUC — Shared Platform and Game Adapter Boundary

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **INTERFACE + APPEND-ONLY REGISTRY SCAFFOLD IMPLEMENTED — NO PRODUCTION GAME ADAPTER**

## 1. Objective

Provide one reusable AUC platform layer for the existing AUREON game and future games, without allowing one game's code, liabilities, randomness or balance to alter another game's accounting.

The platform should own common identity, wallet binding, AUC token routing, custody, randomness verification, exposure accounting, settlement funding, Player Protection claims, event indexing and pause policy. Each game adapter should supply only its immutable game rules and deterministic outcome evaluation under the platform's strict interface.

This is not an ABI freeze, implementation approval, deployment instruction or authorization to change the live DEMO_AUC game.

## 2. Separation of responsibilities

### Shared AUC platform

- Resolve the connected EVM wallet and prove control using a one-time, domain-separated signature challenge.
- Bind the verified wallet to the platform player reference with explicit binding version and history.
- Snapshot the exact bound wallet into each round; wallet changes affect future rounds only.
- Maintain unique round IDs, immutable terms, stake custody evidence, exposure reservations and round state.
- Integrate the selected randomness verifier and enforce proof/finality rules.
- Route exact finalized winnings through the dedicated Game Treasury → Vault → Player Protection funding path.
- Maintain funded player claims and permissionless direct claims by the bound wallet, with no routine founder approval.
- Publish canonical events and provide read-only views for clients and indexers.
- Enforce global pause and narrowly scoped recovery rules.

### Per-game adapter

- Identify its immutable game ID and version.
- Expose the canonical rules/configuration hash.
- Validate game-specific round parameters and stake limits.
- Calculate maximum player outflow for the exact frozen configuration and stake.
- Deterministically map verified randomness to game outcome.
- Calculate exact payable amount in integer AUC base units.
- Return a structured result digest and evidence references.
- Never custody shared platform funds or choose arbitrary player payout recipients.

## 3. Logical interface boundary

The following interface is implemented at `contracts/interfaces/IAureonGameAdapter.sol`. It is an ABI boundary only; it is not a production game adapter or approved game implementation. An append-only owner-managed registry scaffold is implemented separately at `contracts/AureonGameAdapterRegistry.sol`. Its functions are view-only and expose no token transfer, claim, withdrawal or recipient-selection methods. The exact semantics and trust boundaries still require implementation review.

```solidity
interface IAureonGameAdapter {
    function gameId() external view returns (bytes32);
    function gameVersion() external view returns (uint32);
    function rulesHash() external view returns (bytes32);

    function validateRoundConfig(bytes calldata config)
        external view returns (bool);

    function maximumPlayerOutflow(
        uint256 stakeAmount,
        bytes calldata config
    ) external view returns (uint256);

    function deriveOutcome(
        bytes32 roundId,
        bytes32 verifiedRandomness,
        bytes calldata frozenConfig
    ) external view returns (
        bytes32 resultDigest,
        uint256 exactPlayerPayable
    );
}
```

Security requirements:
- Only platform-authorized immutable adapter registrations may be used.
- The platform resolves a registered adapter version and snapshots adapter address, runtime code hash, game ID, game version, rules hash and configuration hash when opening the round.
- A later adapter registration or version change cannot alter existing rounds.
- The adapter receives no authority to transfer AUC, call player claims, change wallets, edit other games or alter treasury budgets.
- Adapter calls must be deterministic, bounded in gas and free of untrusted external calls.
- The platform checks returned payable <= the previously reserved maximum.
- A malicious or buggy adapter must not be able to create an unbacked liability.

## 4. Round identity and immutable snapshot

Every round binds:

- unique round ID;
- player reference and verified wallet snapshot;
- wallet-binding version;
- game ID and adapter address;
- game version, rules hash and complete configuration hash;
- stake amount and custody policy version;
- maximum player-outflow exposure;
- randomness protocol and verifier version;
- chain ID, platform contract and nonce;
- settlement/claim identity domain.

The backend may index these values but cannot overwrite them. If any term differs, the round is a different round and must receive a new ID and fresh exposure reservation.

## 5. Per-game accounting isolation

Each game must have independent accounting buckets for:
- open maximum exposure;
- finalized unpaid Game Treasury obligations;
- principal/refund liabilities, if held in that game custody path;
- operating buffer;
- pending reallocation;
- game-specific jackpot commitments, if applicable.

A shared Game Treasury may be used only if it maintains strict per-game sub-ledgers and aggregate solvency checks across all games. No adapter can spend another game's reserved exposure or liabilities.

Preferred first release: one shared platform, but separate per-game risk limits, rules versions, exposure accounting and jackpot policy. Any shared liquidity pool must be an explicit later decision with aggregate worst-case exposure checks and documented loss-containment behavior.

## 6. Shared money lifecycle

1. Wallet signature verifies ownership; no token transfer occurs.
2. Player selects a game and receives immutable round terms.
3. Platform reserves the maximum player outflow for that game/version.
4. Player authorizes exact stake custody under the selected custody route.
5. Custody evidence confirms stake; round is eligible for randomness.
6. Selected randomness proof is verified and finality policy satisfied.
7. Frozen adapter deterministically derives result and exact payable.
8. Platform enforces the maximum exposure and creates exact finalized obligation.
9. Atomic funding transfers exact winnings from Game Treasury through Vault into Player Protection and records matching liability.
10. Bound player wallet initiates claim; no arbitrary recipient or amount is accepted.
11. Canonical events update indexers and UI; backend mirrors are reconciled to chain state.

Principal refund is a separate route and must not be conflated with step 9 or a winnings claim.

## 7. Wallet binding and account model

- Wallet connection is not proof of ownership.
- Use a one-time nonce challenge with domain, chain ID, expiry and replay protection.
- Support standard EOA signatures and, after separate review, ERC-1271 contract-wallet validation.
- Do not require OKX or MetaMask specifically; support compatible EVM wallets.
- Store no seed phrase or private key.
- A wallet change creates a new binding version and affects only rounds opened after the change.
- A round's frozen wallet cannot be changed by backend profile edits or later wallet rebinding.
- A funded claim remains bound to the wallet frozen when the liability was created.
- Account recovery and lost-wallet migration require a separate carefully reviewed policy; no admin arbitrary claim redirection.

## 8. Versioning and adapter lifecycle

- Game IDs are stable and unique.
- Game versions are immutable once used by an accepted round.
- A new paytable, reel strip, outcome algorithm, feature rule or max exposure creates a new version and rules hash.
- Adapter registration is append-only or governed by a delayed, auditable registry; never silently overwrite an adapter used by open rounds.
- Existing rounds always resolve against their frozen adapter/version.
- Deprecation blocks new rounds but does not erase open rounds, refunds or funded claims.
- New game deployment must pass the same deterministic math, maximum exposure, randomness, custody, refund and adversarial test gates.

## 9. Pause and failure containment

- Global pause may stop new round creation and new stake ingress.
- Per-game pause may stop only the affected game from opening new rounds.
- Existing rounds remain recorded with exposure and principal protected.
- Already-funded Player Protection claims remain available under their own rules.
- An adapter failure cannot change another game's state.
- A randomness provider outage pauses affected new rounds; it does not authorize a fallback operator-selected result.
- A game-specific emergency must not unlock or sweep other segments or another game's funds.

## 10. Required integration tests

### Adapter isolation
- Unregistered adapter rejected.
- Wrong game ID, version, rules hash or configuration hash rejected.
- Adapter cannot transfer tokens or call Player Protection claims.
- Adapter upgrade/replacement does not affect already-open rounds.
- Game A cannot read or mutate Game B round state through its adapter authority.
- One game's pause does not corrupt another game's liabilities.

### Economic and solvency
- Maximum outflow is reserved before stake acceptance.
- Concurrent rounds across games cannot overbook aggregate liquidity.
- Each game sub-ledger reconciles to its rounds.
- Cross-game exposure and principal cannot be double-counted.
- Result payable never exceeds frozen exposure.
- Funding one game reduces only its exact obligation and creates one matching claim liability.

### Wallet and custody
- Signature replay, wrong chain, expired nonce and wrong domain rejected.
- Wallet rebinding affects future rounds only.
- Existing round/claim wallet cannot be changed.
- Exact stake deposit and refund are one-time and canonical.
- Backend-only state cannot confirm a stake or claim.

### Full lifecycle
- End-to-end round from wallet signature to funded claim on Sepolia test assets.
- Invalid proof, timeout, reorg, adapter revert and token-transfer failure paths.
- Claim remains available while new-round pause is active.
- Full Hardhat regression, fuzz and invariant tests across multiple game adapters.

## 11. Recommended rollout

1. Keep existing live DEMO_AUC game unchanged.
2. Complete common wallet-binding and round-term APIs in a test-only integration branch.
3. Complete one audited adapter for the existing game's math, without connecting real AUC.
4. Complete stake custody, principal refund and randomness adapters.
5. Complete atomic winnings funding and Player Protection claims.
6. Run end-to-end Sepolia test asset rehearsal and independent review.
7. Integrate behind an explicit feature flag with DEMO_AUC as the default unchanged mode.
8. Add a second game only after the first adapter passes the complete lifecycle gates.
9. Publish each game's rules, odds, RTP definition, limits and risk policy before any real-value release.

## 12. Current verified boundary

The repository contains design documents, a view-only adapter ABI, an append-only version registry, a transfer-free round-ledger prototype and a first registry-resolving round-controller scaffold. `contracts/AureonGameRoundController.sol` now resolves the registered game/version, enforces the canonical configuration hash, asks the adapter for conservative maximum outflow, reserves that exposure against the live Game Treasury segment balance and stores the frozen configuration. It re-resolves the same adapter/version before calling the adapter for deterministic result derivation. Role-gated operator, custody-verifier and randomness-verifier boundaries are present. The controller is NOT production wagering infrastructure: custody and randomness roles are trusted boundaries, no on-chain stake escrow/proof verification/refund/claim/payout exists, and outstanding obligations cannot yet be funded/cleared through a production route. The mock treasury and mutable mock adapter are test-only and must never be deployed. The production Game Treasury and Player Protection remain locked shells. No production game adapter, wallet connector, custody route, randomness proof verifier or payout implementation is merged. No live game code is changed. No AUC contract is deployed.

The interface ABI is checked by `test/AureonGameAdapterInterface.test.js`. The round-ledger snapshot is checked by `test/AureonGameRoundLedger.test.js`. The append-only version registry is at `contracts/AureonGameAdapterRegistry.sol`; it records adapter address, runtime code hash, game/version identity, rules hash and configuration hash. Registration is owner-only and strictly increasing per game ID; old versions cannot be overwritten or deleted, and `resolve` fails closed if code or declared identity changes. Registry tests are in `test/AureonGameAdapterRegistry.test.js`. The controller and its boundary tests are in `contracts/AureonGameRoundController.sol` and `test/AureonGameRoundController.test.js`. The registry/controller do not prove that an adapter is economically correct, independently audited, non-proxy by construction, or safe for real-value play. The configured verifier roles are trusted inputs, not proof-verification implementations. This is not production game integration, an audit, legal opinion, or authorization to accept real-value play.
```

## 13. Related specifications

- [Wallet binding and multi-game integration plan](./AUC_GAME_PLATFORM_INTEGRATION_AND_WALLET_BINDING_PLAN.md).
- [Player principal custody and refund accounting](./AUC_PLAYER_PRINCIPAL_CUSTODY_AND_REFUND_ACCOUNTING_SPEC.md).
- [Randomness, finality and failure policy](./AUC_RANDOMNESS_FINALITY_AND_FAILURE_POLICY.md).
- [5×3 game math and maximum exposure](./AUC_GAME_MATH_AND_MAXIMUM_EXPOSURE_SPEC_DRAFT.md).
- [Game Treasury implementation readiness](./AUC_GAME_TREASURY_IMPLEMENTATION_READINESS.md).

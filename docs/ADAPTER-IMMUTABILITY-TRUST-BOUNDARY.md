# AUREON adapter immutability and proxy trust boundary

Status: security review requirement. This document records a limitation of the current registry; it does not certify any deployed adapter.

## What the registry actually pins

On registration, `AureonGameAdapterRegistry` records the adapter address, its `EXTCODEHASH`, the declared game ID/version, rules hash and configuration hash. On resolution it checks that the runtime code hash and declared identity still match.

This is useful integrity checking for a direct, immutable implementation contract. It is not a general proof that the address is non-proxy or that the logic behind it cannot change.

## Critical proxy limitation

A delegatecall proxy can keep the same runtime bytecode at the adapter address while its implementation pointer changes in storage. In that case:

- `EXTCODEHASH(proxy)` remains unchanged;
- proxy calls can delegate `gameId()`, `gameVersion()`, `rulesHash()` and `configurationHash()` to the new implementation;
- the new implementation can preserve those four metadata values while changing `validateRoundConfig()`, `maximumPlayerOutflow()` or `deriveOutcome()`.

Therefore the current registry can accept a proxy whose evaluator logic is upgradeable, even though the registry record appears unchanged. The registry does not generically detect every proxy family, beacon, diamond, clone or custom delegation mechanism. A code-hash pin alone must never be described as proof of immutability.

The NatSpec on `AureonGameAdapterRegistry` has been corrected to state this limitation explicitly.

## Regression proof added

The test suite now includes two explicitly test-only contracts:

- `TestOnlyUpgradeableAdapterProxy`: a minimal delegatecall proxy with a mutable implementation pointer.
- `TestOnlyAdapterImplementation`: implementations with identical game ID, version, rules hash and configuration hash, but deliberately different payable outcomes.

The registry test registers the proxy while it delegates to implementation v1, upgrades it to implementation v2, then demonstrates all three facts together: the proxy runtime code hash is unchanged, the registry still resolves the same record, and the delegated payable result has changed. This is a negative security test that documents the current limitation; it is not a fix or a reason to permit proxy adapters.

## Mandatory production registration review

Before any production game adapter is registered:

1. Deploy a dedicated adapter version as a direct contract, not a proxy, beacon, diamond, clone or delegatecall router.
2. Verify the deployed runtime bytecode against the exact compiler build, source commit, compiler settings, linked libraries and constructor/immutable values.
3. Review the full runtime bytecode and source for `DELEGATECALL`, `CALLCODE`, mutable implementation pointers, external evaluator calls and mutable rule/configuration setters.
4. Inspect relevant known proxy storage slots and implementation/beacon metadata as an additional check; do not treat this alone as exhaustive proof.
5. Verify all rule data is embedded immutably or cryptographically committed in the registered rules/configuration hashes. Confirm there is no privileged path that can alter evaluation semantics.
6. Independently reproduce the adapter's maximum-outflow calculation and deterministic outcome logic from the exact deployed version.
7. Record the deployed address, runtime code hash, source commit, build metadata, rules hash, configuration hash and reviewer sign-off in the release evidence.

If a proxy is ever intentionally used in a future architecture, it requires a separate explicit upgrade-governance design, timelock/incident policy and review. It must not pass through the current “immutable adapter” release gate by assumption.

## Current status and release rule

No production game adapter is approved by this note. The five game experiences remain unintegrated at the on-chain adapter layer. Test mocks are not production implementations.

Do not register or use an adapter for real-value rounds until this review is complete, the full game-specific integration gate is satisfied, and the wider platform has passed independent security review. No contract deployment, token mint, wallet signing or transfer is authorized by this document.

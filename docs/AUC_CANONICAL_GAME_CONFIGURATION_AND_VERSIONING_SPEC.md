# AUREON — Canonical Game Configuration and Versioning Contract

Status: ENGINEERING SCHEMA DRAFT — NO GAME RULES, ODDS, RTP, PAYTABLE OR RANDOMNESS PROVIDER APPROVED.

## Purpose

Every AUC-enabled game must publish one immutable, canonical configuration before accepting a real-value round. The configuration is the shared source of truth for the frontend display, backend validation, off-chain analyzer and on-chain round adapter. A game may have many versions; an already-open round must retain the exact version and hash with which it was opened.

This schema is deliberately descriptive. It does not assign reel symbols, odds, prizes, RTP, stake tiers, jackpot amounts or a randomness provider.

## Required configuration envelope

A versioned configuration must contain:

- schemaVersion: supported schema integer.
- gameId: stable lowercase slug identifying the game, not its display name.
- gameVersion: monotonically increasing positive integer for that game.
- currency: symbol AUC and decimals 18.
- stake: minBaseUnits, maxBaseUnits and an explicit non-empty allowlist of allowedBaseUnits. All amounts are canonical decimal strings, not JSON floating-point numbers.
- symbols: a non-empty, unique symbol-ID registry.
- reels: exactly five ordered, non-empty strips; every symbol ID must resolve to the declared registry. The array order and each strip's symbol order are significant.
- evaluator: model identifier, evaluator identifier and positive evaluator version.
- randomness: protocol identifier, protocol version and stop-mapping version. UNSELECTED is a planning placeholder only and MUST fail the production-release gate.
- paytable: paytable version and ordered entries. Entries must encode every award and qualifying condition without ambiguous shorthand.
- features: explicit ordered rules and a positive maximum total number of feature steps. A game with no features uses an empty rules array and a finite base-game step bound.

### Current schema-v1 validator boundary

- Each paytable entry must define exactly one trigger form (`symbol`, `symbols`, or a non-empty `trigger` identifier), exactly one award form (fixed `awardBaseUnits` or a complete multiplier numerator/denominator pair), and a non-empty `source`.
- Optional `minMatch` and `maxMatch` must appear together and be ordered.
- The current schema-v1 validator deliberately accepts only an empty `features.rules` array. Non-empty feature rules are rejected until their exact field schema, transition semantics, retrigger limits and payout effects are separately specified and versioned. Do not bypass this fail-closed boundary by placing arbitrary objects in the rules array.
- Adding feature-rule support requires a reviewed schema revision and matching tests; it must not silently change the meaning of an existing config hash.
- payout: denomination, integer multiplier scale and a named rounding-rule identifier. No floating-point payout arithmetic is permitted.

The complete config must be valid canonical JSON. Monetary values, probability weights, multipliers and other quantities that may exceed JavaScript's safe integer range must be encoded as canonical decimal strings or explicit rational numerator/denominator strings. Arrays preserve order; object keys are sorted for hashing.

## Canonical identity

1. Validate the schema and reject unknown fields, unknown schema versions, duplicate stake tiers, invalid bounds, empty strips, undeclared/empty symbol IDs, non-finite feature paths, and unsafe numeric values.
2. Serialize the complete configuration as UTF-8 canonical JSON: recursively sort object keys lexicographically, preserve array order, use JSON string escaping, and reject undefined, NaN, Infinity, functions, BigInt JSON values and prototype-bearing objects.
3. Compute configHash = keccak256(canonicalJsonBytes) for the EVM-facing protocol. An off-chain SHA-256 digest may be used as a supplementary artifact checksum, but it is not a substitute for the EVM config hash.
4. Store gameId, gameVersion, configHash, evaluator version and the exact stake with every round before accepting the stake.
5. A config change creates a new gameVersion and hash. Never mutate a version already referenced by a round.

The current JavaScript validator performs structural checks and can report whether separately supplied release-evidence fields are complete. That evidence object is not part of the canonical config hash and is not cryptographically authenticated by the validator. Structural validation or evidence completeness MUST NOT be treated as an approval, independent audit, or deployment authorization.

Implementation note: a JavaScript implementation must use a reviewed canonical-JSON encoder and an Ethereum-compatible Keccak-256 implementation. Node's built-in SHA3-256 is not Keccak-256 and must not be substituted.

## Validation invariants

- minBaseUnits > 0; maxBaseUnits >= minBaseUnits; every allowed stake is unique and lies within the inclusive bounds.
- AUC denomination uses 18 decimals; all on-chain amounts are integer base units.
- Exactly five reel strips exist; every strip is non-empty; every symbol reference in strips, paytable and features resolves to a declared symbol registry.
- Reel stop selection and 3-row window construction are deterministic and versioned.
- Every paytable entry has an unambiguous trigger, stake basis, award formula, cap, source of funds and rounding rule.
- Every feature branch terminates within an explicit finite step bound. Retriggers cannot extend the bound.
- Every player-directed outflow is classified by source (at minimum GAME, PLAYER_PROTECTION, JACKPOT or REFUND where applicable); per-outcome source amounts must sum exactly to total player outflow.
- The maximum-exposure artifact must cover every allowed stake and every valid terminal path, including features, retriggers, refunds and separately funded jackpots. It must reference the exact configHash.
- Probability weights must be exact rational values and sum exactly to one across the complete outcome space. Sampling/simulation alone cannot establish RTP or maximum exposure.
- Randomness provider, verifier, request/round binding, callback failure, timeout, reorg and finality behavior must be approved and versioned before production release.

## Separate maximum-exposure artifact

Do not embed an unverified maximum as an operator-editable number in the game config. Produce a separately reviewed analysis artifact containing:

- gameId, gameVersion, configHash and analyzer/evaluator versions;
- every allowed stake in base units;
- exact maximumPlayerOutflow for each stake;
- maximum outflow broken down by funding source;
- exact RTP numerator/denominator and the declared RTP definition;
- outcome-space completeness statement, feature branch coverage and reproducible test vectors;
- independent reproduction result and reviewer identity/date.

The on-chain round opener must accept only a registered config hash and a maximum-exposure value proven to belong to that exact version/stake pair. It must reserve the full maximum before accepting the stake.

## Release gates

A configuration remains DRAFT until the symbol registry, reel strips, paytable, feature rules, stake tiers, integer rounding, jackpot interaction, randomness protocol and maximum-exposure artifact are all frozen and independently reproduced. A draft hash is useful for review and change detection; it is not authorization to accept AUC.

## Multi-game platform boundary

The shared AUC platform owns wallet binding, player identity reference, token denomination, treasury solvency checks, round registry, pause/finality policy and funded player liabilities. Each game adapter supplies only its immutable game/rules version, stake request, deterministic proof-derived outcome and exact source-separated settlement result. One game's open exposure or jackpot reserve must never be silently borrowed by another game.

No live DEMO_AUC code or existing game behavior is changed by this document.

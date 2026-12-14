# AUREON game integration manifest — template

Copy this file once per game. Do not fill unknown values by guessing. A game remains NOT READY until every required field is supported by its actual source and reproducible tests.

## Identity and source
- Display name:
- Stable game ID:
- Game version:
- Source repository:
- Source branch / commit:
- Source file paths:
- Browser/client entry point:
- Server/authoritative evaluator entry point:
- Current status: SOURCE_NOT_LOCATED | INVENTORIED | MATH_REVIEW | ADAPTER_IMPLEMENTATION | SHARED_TESTS | READY_FOR_RELEASE

## Rules and configuration
- Rules document/source:
- Canonical configuration format:
- Configuration hash:
- Board / reel / deck / wheel definition:
- Symbol / card / segment registry:
- Lines / ways / combination rules:
- Wild / joker / scatter / bonus rules:
- Retrigger and terminal conditions:
- Feature-state bounds:
- Versioned paytable:
- Stake tiers and denomination:

## Deterministic outcome and randomness
- Randomness source:
- Mapping from verified randomness to game result:
- Determinism test vectors:
- Replay / duplicate-round protections:
- Any client-controlled inputs (must not determine payout):

## Financial exposure
- Maximum player outflow per stake/config:
- Proof method (exhaustive enumeration or justified bound):
- GAME-funded maximum:
- JACKPOT-funded maximum:
- Other player-payable sources:
- Rounding and base-unit rules:
- Treasury source routing:
- Maximum exposure regression test:

## Independent verification
- RTP calculation artifact:
- Independently reproduced RTP:
- Independent maximum-exposure review:
- Boundary and malformed-config tests:
- Feature/retrigger terminal-path tests:
- Gas / execution bound:
- Shared integration suite result:
- Reviewer and review date:

## Release decision
- Unresolved issues:
- Security review:
- Legal/compliance review:
- Approved immutable adapter address (only after separately authorized deployment):
- Release decision: BLOCKED | APPROVED

## Non-negotiable gate
A game-specific adapter contains only that game's immutable rules, canonical configuration, deterministic outcome mapping and provably bounded maximum exposure. Treasury custody, wallet binding, randomness verification, round authority, player protection, settlement, claims and emergency controls remain in shared AUREON infrastructure. No production registration or real-value play before every release gate is evidenced.

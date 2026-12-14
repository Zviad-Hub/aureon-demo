# AUREON game adapter integration gate

Status: count-independent architecture checklist for all AUREON game experiences (user-confirmed: more than five, at least six). No production game adapter is registered in the current contract branch; `MockAureonGameAdapter` is test-only and deliberately mutable. The JavaScript math analyzers are off-chain review utilities, not on-chain payout logic.

## Shared adapter contract requirements

Every production game version must be a separately deployed, immutable, non-proxy contract implementing `IAureonGameAdapter`.

It must provide:

- Stable `gameId`, monotonically increasing `gameVersion`, immutable `rulesHash` and canonical `configurationHash`.
- Strict canonical configuration validation; reject unknown fields, invalid symbols, unsupported feature flags and unsafe numeric values.
- A deterministic, integer-only `maximumPlayerOutflow(stake, config)` that includes every player-payable source and never understates any possible outcome.
- A deterministic `deriveOutcome(roundId, verifiedRandomness, frozenConfig)` that has no mutable external reads, no external calls, no token movement and no player-selected payout recipient.
- Explicit bounded feature/retrigger steps, terminal conditions, multiplier bounds, rounding rules, symbol mapping and versioned paytable.
- A reproducible math artifact and independently reproduced maximum-exposure result tied to the exact configuration hash.
- Gas-bounded execution and adversarial tests for maximum values, malformed config, edge cases and every terminal branch.

## Multi-game integration checklist (no fixed game-count limit)

The user confirms more than five game experiences have been created. The currently inspected repository contains only one identifiable game source (`index.html`); the remaining game sources must be located and inventoried before integration. The architecture has no five-game cap. For every game, regardless of total count, the implementation work must produce all of the following before registry approval:

1. Exact name/ID and immutable version.
2. Canonical reel strips or equivalent finite outcome space.
3. Full symbol registry and all paylines/ways/combination evaluation rules.
4. Exact feature logic: wilds, jokers, bonus triggers, retriggers, caps and terminal paths.
5. Exact payout denomination and rounding policy in AUC base units.
6. Exhaustive or formally justified maximum total player outflow.
7. Source breakdown for GAME versus JACKPOT exposure and an explicit settlement route for each source.
8. Independent reproduction of RTP and maximum exposure from the exact frozen configuration.
9. A test proving no result can pay more than the reserved exposure.
10. A test proving the same round/randomness/configuration always yields the same digest and payable amount.

## Treasury-source gap

The current Controller reserves one aggregate maximum outflow against Game Treasury liquidity. The current positive payout route also pays the entire finalized payable from Game Treasury. Jackpot Treasury is a separately funded locked segment with no payout function yet; Company Treasury is likewise a locked segment with no outbound function.

Therefore, source-specific jackpot payments are not implemented. A future adapter must not simply label part of a payout as JACKPOT unless the controller, Vault, Jackpot Treasury and Player Protection liability model can atomically reserve and fund that source. Until that exists, any adapter used for the current positive settlement route must conservatively keep the full payable within the Game Treasury-funded exposure model.

## Release gate

Do not register a real game adapter or connect real-value rounds until its complete rules and paytable are represented in immutable code, the maximum-outflow proof is independently reproduced, source-specific treasury routing is complete, and the adapter passes the shared integration suite. A visual game or browser-side result is not authoritative evidence of an on-chain game result.

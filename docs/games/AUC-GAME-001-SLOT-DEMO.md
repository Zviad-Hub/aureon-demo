# AUREON Game 001 — 5×3 fantasy slot demo

**Status:** DEMO_SOURCE_INVENTORIED — NOT AN AUC PRODUCTION ADAPTER  
**Source of truth inspected:** `index.html`, `supabase/functions/hyper-function/index.ts`, and the server-round migrations on `token/auc-sepolia-foundation`.  
**Important:** this manifest records existing demo behavior only. It does not approve the paytable, RTP, odds, randomness or real-value use.

## Identity and presentation
- Stable catalog ID: `AUC-GAME-001` (inventory label only; not yet a registered on-chain gameId).
- Display: AUREON 5×3 fantasy slot demo.
- Three selectable worlds: The Origin, The Beyond and The Vault. These are presentation/progression environments within one game implementation, not three separate game engines.
- Board: 3 rows × 5 columns.
- Selectable horizontal lines: row indexes 0, 1 and 2; one to three may be selected.
- Allowed demo stakes in the Edge Function and stake migration: 5, 10, 20, 25, 50, 100, 250, 500 and 1,000 virtual AUC points.

## Symbols and server-side outcome generation
- Symbols: diamond, orb, moon, key, coin, star and joker.
- The trusted Edge Function creates the 3×5 result server-side using `crypto.getRandomValues`.
- Current implementation intends a 5.5% Joker chance; remaining selections are distributed across the six base symbols.
- The browser `randomGrid()` is presentation/fallback animation code; accepted round result comes from `play_game_round` in the Edge Function.
- The demo Edge Function now uses rejection sampling before modulo reduction, removing range-mapping modulo bias for its bounded integer selections. A regression test checks this implementation. This remains server-side demo CSPRNG, not VRF or an on-chain proof.
- This is server-side CSPRNG demo randomness, not Chainlink VRF and not a cryptographic on-chain proof.

## Paytable and evaluation observed in both client display code and Edge Function
| Symbol | Base multiplier |
|---|---:|
| diamond | 5.2× |
| orb | 3.9× |
| moon | 3.25× |
| key | 2.6× |
| coin | 1.95× |
| star | 1.3× |

- Joker is a wild substitute for each base symbol; it is not a standalone paytable entry.
- For each selected horizontal row, evaluator finds the best contiguous run of at least three matching/substituted symbols.
- Run multiplier is `baseMultiplier × (runLength − 2)`.
- If the winning run contains at least one Joker, the run multiplier is doubled.
- At most one best run is paid per selected row.
- Total stake is divided by the number of selected rows; row awards are summed.
- Server uses integer payout units (multiplier × 100) and floors the aggregate win with integer arithmetic to whole demo credits; it does not rely on floating-point line-stake multiplication.
- No certified RTP, probability statement or approved AUC paytable exists.

## Exact RTP and exposure audit\n\nA reproducible exact finite-outcome analysis is recorded in [AUC-GAME-001-SLOT-RTP-AUDIT.md](AUC-GAME-001-SLOT-RTP-AUDIT.md). Under the current demo distribution and paytable, the unrounded expected gross return is approximately 80.7395%; whole-credit rounding across allowed stakes and one to three selected rows gives approximately 77.7166%–80.7395%. This is a demo-only result and is not an approved AUC RTP or the separate 93% player-pool policy.\n\n## Maximum demo round exposure
- Maximum base multiplier is diamond 5.2×.
- A five-symbol run with at least one Joker has a maximum row multiplier of 5.2 × (5 − 2) × 2 = 31.2×.
- Because the total stake is divided across selected rows and each selected row can pay at most its line stake ×31.2, the aggregate game-win bound is at most 31.2× the total stake (before the server's final floor).
- The SQL round table/function uses a 32× stake ceiling, which is a conservative hard cap above the observed 31.2× evaluator maximum.
- This is only the slot-spin win bound. Treasure/chest rewards use separate server RPCs and must be inventoried and bounded independently before any AUC adapter.
- The 32× database cap is a defensive ceiling, not evidence that the paytable is fair or that any real treasury is funded.

## Server settlement and authority
- Client calls Edge Function action `play_game_round` with stake, selected row indexes and UUID round ID.
- Edge Function validates the stake, line indexes and UUID, creates the grid, evaluates the win and calls `settle_aureon_game_round`.
- SQL settlement locks the player's demo credit account, checks balance, inserts the round and ledger entries, updates balance atomically, and makes round IDs idempotent.
- The client renders the server-returned grid and balance; its local animation grid is not the accepted result.
- These are demo-credit/Supabase mechanisms. They are not the shared AUC contract adapter, VRF consumer, Treasury Vault or on-chain Player Protection path.

## Required before a future AUC adapter
1. For an AUC adapter, replace the demo CSPRNG with the shared, audited VRF pipeline and publish deterministic mapping/test vectors.
2. Freeze a canonical immutable configuration with exact symbol weights, stake tiers, row selection semantics, payout base units and evaluator version.
3. Replace floating-point multipliers and line-stake arithmetic with exact integer/rational arithmetic and explicit rounding.
4. Independently reproduce the full outcome distribution and theoretical RTP; do not infer RTP from simulation.
5. Exhaustively or formally bound maximum player outflow for every allowed stake and feature/reward branch.
6. Inventory and separately bound treasure/chest reward RPCs and their funding source.
7. Add deterministic test vectors and adversarial tests for all symbol runs, Joker positions, multiple rows, stake division, maximum stake and rounding.
8. Implement a production immutable adapter using shared AUREON infrastructure; do not port the demo ledger as token custody.
9. Pass the shared integration suite and the game-specific suite. No real-value rounds until security, funding, legal/compliance and release gates are satisfied.

## Explicitly not approved or not established
- No production adapter address or on-chain registration.
- No certified RTP, fairness audit or approved odds.
- No Chainlink VRF integration for this demo source.
- No AUC denomination/base-unit mapping.
- No real token custody, payout, jackpot source or live withdrawal route.
- No approval to launch this demo paytable with real-value AUC.

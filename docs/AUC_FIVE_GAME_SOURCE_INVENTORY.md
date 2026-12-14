# AUREON — Multi-Game Source Inventory (6+ Games)

Status: UPDATED 2026-12-14 — USER CONFIRMS MORE THAN FIVE GAMES (AT LEAST SIX); SOURCE INVENTORY INCOMPLETE; NO PRODUCTION GAME INTEGRATION AUTHORIZED.

## Scope inspected
Repository: Zviad-Hub/aureon-demo  
Branch: token/auc-sepolia-foundation  
Inspected source: root index.html and repository root directory listing.

## Confirmed source currently visible in this repository

A detailed observed-behavior manifest is now recorded at [`docs/games/AUC-GAME-001-SLOT-DEMO.md`](games/AUC-GAME-001-SLOT-DEMO.md). It documents the client/server paytable, symbols, line evaluation, stake allowlist, demo settlement route, and explicit gaps before any AUC adapter.
- `index.html` contains one 5×3 slot-style DEMO_AUC game implementation.
- The game presents three selectable worlds: The Origin, The Beyond and The Vault.
- Those three worlds are environment/progression choices within the same game implementation; they are not evidence of three separately versioned game engines.
- The file contains a single spin flow and demo-credit settlement path.
- Existing demo behavior and its Supabase/Edge Function integration must remain unchanged while AUC work proceeds.

## Confirmed game count and source inventory status
- The user has corrected the count: **more than five separate games have already been created (at least six)**. This user-provided count supersedes the earlier five-game assumption.
- Game source confirmed in this repository: one 5×3 slot-style demo in `index.html`. The three worlds (The Origin, The Beyond, The Vault) are environments/progression within that one implementation, not separate game engines.
- The remaining games (at least five additional games) are not currently represented by identifiable standalone source files in this repository's inspected root or `games/` directory; that directory is absent.
- Their names, mechanics, and source locations must be mapped from the actual source artifacts before any game-specific adapter is written. Do not invent them.

## Required intake for each additional game
For each game, record:
1. Stable game ID and source repository/path/branch.
2. Entry point and complete rules/evaluator source.
3. Symbol/board/reel definitions and all outcome branches.
4. Exact stake tiers, payout formula, rounding and maximum player outflow.
5. Feature/retrigger/bonus/jackpot behavior and finite termination bound.
6. Randomness inputs and deterministic result mapping.
7. Existing backend/database dependencies and wallet/balance assumptions.
8. Reproducible test vectors and independent math review status.

## Integration rule
No game may accept AUC until its source is reviewed, its immutable config and evaluator versions are frozen, its complete outcome space and source-separated maximum outflow are independently reproduced, and a production adapter passes the shared platform tests. Never transplant DEMO_AUC settlement logic into the AUC contracts by assumption.

## Next step
Locate and map the source artifacts for all remaining games (at least five additional games), then produce one manifest per game. Until those sources are available, continue shared-platform work without fabricating game-specific rules.

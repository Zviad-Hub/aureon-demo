# AUREON — Multi-Game Source Inventory

Status: INITIAL REPOSITORY INVENTORY — INCOMPLETE; NO GAME INTEGRATION AUTHORIZED.

## Scope inspected
Repository: Zviad-Hub/aureon-demo  
Branch: token/auc-sepolia-foundation  
Inspected source: root index.html and repository root directory listing.

## Confirmed source currently visible in this repository
- `index.html` contains one 5×3 slot-style DEMO_AUC game implementation.
- The game presents three selectable worlds: The Origin, The Beyond and The Vault.
- Those three worlds are environment/progression choices within the same game implementation; they are not evidence of three separately versioned game engines.
- The file contains a single spin flow and demo-credit settlement path.
- Existing demo behavior and its Supabase/Edge Function integration must remain unchanged while AUC work proceeds.

## Five-game inventory status
- Game 1: one 5×3 slot-style demo source is located in `index.html`; this is a demo reference only, not an AUC production adapter.
- Games 2–5: no separate source files or directories for four additional game engines were identified in the inspected repository root or its `games` directory path (which is absent).
- The user has stated that five games have been created, but the other four source locations are not established by this repository inspection. Do not invent their names, mechanics, odds, paytables or code locations.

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
Locate the remaining four game source repositories/files, then produce one manifest per game. Until those sources are available, continue shared-platform work without fabricating game-specific rules.

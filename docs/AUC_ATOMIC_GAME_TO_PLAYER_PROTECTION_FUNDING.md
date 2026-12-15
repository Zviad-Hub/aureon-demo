# AUREON Atomic Game-to-Player-Protection Funding Interface

Status: **PARTIALLY IMPLEMENTED — ATOMIC GAME-SETTLEMENT FUNDING AND DIRECT PLAYER CLAIM EXIST; PRODUCTION FLOW REMAINS INCOMPLETE**

## 1. Purpose and binding product rule

This specification defines the proposed route for moving a finalized, payable game result into Player Protection. It is a prerequisite to automatic player withdrawals, not an implementation or deployment authorization.

Ordinary withdrawals of finalized and funded player liabilities must not require the founder's OKX signature or routine admin approval. The player initiates their own claim. The founder's single OKX wallet remains the only owner wallet for owner-controlled Treasury actions; the game settlement controller and restricted claim-authorization service are not owner wallets.

The current branch implements part of this flow: the Vault reads frozen settlement terms from the Controller, requires `RESULT_FINALIZED`, asks Game Treasury to release the exact payable amount, forwards it to Player Protection, records a unique claim for the frozen wallet, and marks the round funded in the same transaction. Player Protection then permits that wallet to claim the exact amount once. The controller's randomness/custody roles are still trusted boundaries, and this is not a complete production game or deposit flow.

## 2. Required end-to-end atomic flow

A single EVM transaction must perform every step below. If any call, transfer, validation or accounting update fails, the entire transaction reverts.

1. An authoritative settlement process finalizes a unique game round. The on-chain Game Treasury record fixes the round ID, player wallet, game/paytable version, exact payable amount and settlement status. The player wallet was bound before the round opened.
2. An approved settlement controller, or another explicitly approved non-owner executor, asks Game Treasury to fund that finalized settlement. It supplies no new recipient or arbitrary amount.
3. Game Treasury verifies that the round is final, not void, disputed or already funded, and that its accounting contains the exact unpaid obligation. It marks the settlement as in-progress before external calls and reduces its unpaid-obligation bucket only within the same transaction.
4. Game Treasury calls the fixed Vault's dedicated fundFinalizedPlayerLiability(settlementId) entrypoint. It does not transfer directly to Player Protection.
5. Vault accepts this call only from the fixed Game Treasury address. It rejects a paused or unconfigured system, a zero or duplicate settlement ID, zero amount, wrong token or mismatched source segment. Vault obtains the exact player and amount from the Game Treasury's finalized settlement record; it does not accept caller-selected values.
6. Vault calls a narrowly scoped releaseFinalizedSettlement(settlementId) callback on Game Treasury. Game Treasury permits this callback only from the fixed Vault, returns the frozen player and exact amount, marks the settlement funded exactly once, and transfers that exact AUC amount to the Vault.
7. Vault verifies that its token balance increased by exactly the returned amount during this callback. It then transfers the same amount to the fixed Player Protection Reserve and calls its dedicated recordFundedLiability(settlementId, player, amount, sourceType) function.
8. Player Protection accepts liability creation only from the fixed Vault. It verifies the settlement ID is unused, the recipient and amount are valid, the token is configured, and its actual token balance equals its previously accounted reserve balance plus this exact funding amount. It then increases the player's liability, aggregate outstanding liability and accounted reserve balance by exactly the same amount.
9. Vault marks the settlement ID consumed and emits a cross-contract funding event. The Game Treasury's unpaid obligation is now discharged into the Player Protection liability; the same obligation exists in exactly one segment, not both.

Exact function signatures may change during implementation review. The authority boundaries, immutable source of amount/recipient, one-time settlement ID, exact balance deltas and all-or-nothing atomicity are mandatory.

## 3. Settlement finality and authority boundary

The funding handoff is not allowed to decide whether a game round was won. It may move only an obligation that a separate, authoritative on-chain settlement record has already finalized.

Keep these two operations separate:

1. **Finalize the round:** establish the unique round outcome and calculate its exact payable amount under the immutable game/paytable version.
2. **Fund the player liability:** move that already-finalized amount atomically through the Vault into Player Protection. The funding executor cannot alter the outcome, amount or recipient.

### 3.1 What must be fixed when a round opens

Before accepting the player's stake, the Game Treasury must store an immutable round record binding at least:
- unique round ID and player wallet;
- exact stake amount and its custody/escrow reference;
- game rules and paytable version;
- maximum payable exposure reserved for this round;
- randomness request/commit reference and the approved randomness protocol version;
- creation block/time and the chain-specific expiry/finality policy.

A wallet change after round opening must not change the recipient. The browser may display the round but cannot author any of these authoritative fields.

### 3.2 Who may finalize a result

No settlement role, backend service, admin page or founder wallet may simply submit a player, payout amount or "win" flag and cause it to become final.

The selected randomness and settlement design must provide verifiable evidence that the Game Treasury contract can validate, or a separately reviewed proof-verifier contract with a narrowly defined interface. The contract must derive the outcome and payout from the bound round data and immutable paytable rules; it must not trust a caller-supplied payout amount.

A VRF coordinator callback is one possible architecture, not a decision already made. A commit-reveal design is another possibility, but its reveal deadlines, non-reveal penalties, manipulation resistance and deterministic void/refund path must be specified and independently reviewed before selection. The existing Supabase Edge Function's server-generated demo grid is not acceptable evidence for a real AUC win.

Until a verifiable randomness/finality architecture is selected and reviewed:
- no real AUC wager may be accepted;
- no real AUC round may be marked payable;
- no backend signature may substitute for randomness proof;
- no manual admin or founder override may create or edit a payable result.

### 3.3 Settlement executor is not a payout authority

After the contract has independently marked a round final and fixed its payable amount, the funding call should be permissionless where practical: any account may submit `fundFinalizedPlayerLiability(settlementId)` and pay its own gas. The call can succeed only for the exact stored, finalized, unfunded obligation.

If implementation constraints require a restricted executor, its role must be limited to triggering this exact handoff. It must not be able to:
- create or finalize rounds;
- choose or modify player, stake, outcome, paytable version or payout;
- increase Game Treasury exposure or create liabilities;
- choose a token, Vault, segment or destination;
- bypass finality, proof verification, solvency, pause or replay checks.

No executor key, role holder or backend credential is selected by this document. Do not add a new privileged key merely for convenience. If a permissionless executor is viable, prefer it over a privileged settlement-trigger role.

### 3.4 Finality, reorgs and voids

The round state machine must distinguish open, randomness-pending, proof-verified, finalized, void/refund-pending, refunded, disputed and funded states. Funding is allowed only from the finalized state.

The finality threshold must be explicitly selected for the eventual chain and proof provider; do not copy the current demo's Sepolia confirmation setting as a production policy. A reorg or proof-provider failure must not permit a second outcome or release an existing obligation prematurely. Void/refund rules, expiry and non-reveal behavior must be deterministic, published and tested before AUC wagers are enabled.

## 4. Proposed narrow interface boundary

These are conceptual interfaces only, not Solidity declarations ready to deploy.

### Game Treasury

- fundFinalizedPlayerLiability(settlementId): callable by the approved settlement controller or a permissionless executor after finality; no caller-supplied amount or recipient.
- releaseFinalizedSettlement(settlementId): callable only by the fixed Vault during the same transaction; returns the frozen player and exact amount and transfers only that amount to the Vault.
- Read-only settlement data exposes status, player, exact payable amount, game version and source proof/reference.

Game Treasury must prove that the amount is covered by its own actual balance and its open-round exposure/finalized-obligation ledger. A caller cannot create or increase an obligation through this funding interface.

### Treasury Vault

- fundFinalizedPlayerLiability(settlementId): callable only by the fixed Game Treasury; no arbitrary token, source, destination, amount or recipient parameters.
- The Vault calls back only to its fixed Game Treasury and forwards only to its fixed Player Protection recipient.
- The route is independent of the Vault's one-time initial segment budget and timelocked owner release queue. It is a narrowly scoped settlement handoff, not a general rolling release API or generic sweep.
- Reentrancy protection, duplicate-ID protection, exact before/after balance checks and pause-domain checks are mandatory.

### Player Protection Reserve

- recordFundedLiability(settlementId, player, amount, sourceType): callable only by the fixed Vault.
- It records a liability only after exact funds have arrived.
- It has no owner override for player, amount or settlement ID and no manual approval flag.
- A later claim function is separate and may pay only the exact player liability under the automatic claim policy.

## 5. Accounting invariants and conservation

Use integer AUC base units only.

Game Treasury must maintain actual token balance, open-round maximum exposure, finalized unpaid obligations, approved operating buffer and pending reallocation reservations.

Before a round is accepted, free Game liquidity must cover its maximum exposure. A finalized payable amount remains in Game Treasury's unpaid obligations until the atomic handoff succeeds.

Player Protection must maintain actual AUC token balance, an internally accounted reserve balance, each player's finalized unpaid liability, aggregate outstanding liability (including reserved and in-flight claims), approved buffer and pending outgoing reallocation reservations.

At every completed funding transaction:

- Game Treasury unpaid obligations decrease by exactly the funded amount.
- Player Protection player liability and aggregate outstanding liability increase by exactly that amount.
- Player Protection actual token balance and accounted reserve balance increase by exactly that amount.
- The settlement ID becomes consumed exactly once.

The same obligation is removed from Game Treasury and created in Player Protection atomically. It must never be simultaneously counted in both, nor absent from both.

Player Protection solvency remains: actual reserve balance must be at least total outstanding liability plus the approved buffer.

A claim reservation remains included in total outstanding liability; it is not subtracted a second time. A successful player claim reduces actual reserve balance, accounted reserve balance, player liability and aggregate liability by the exact same amount in the same transaction.

The reserve's accounted-balance check is a reconciliation guard. Because the token blocks direct transfers into segment contracts except from the Vault, Player Protection can require its observed token balance to equal its prior accounted balance plus the exact new Vault funding amount. Any discrepancy fails closed and requires investigation.



### Initial reserve accounting baseline

Before enabling the liability ledger, Player Protection must establish its accounted-balance baseline exactly once after its one-time Vault allocation is complete and reconciled. The initialization function must read the actual AUC token balance on-chain; it must not accept an owner-supplied balance. Initialization is allowed only while there are no player liabilities, claims, funding handoffs or outgoing reservations. The observed balance becomes the initial accounted reserve balance, and the event records the block context and configuration version. If the actual balance later differs from the accounted balance, new funding and claims fail closed pending reconciliation. This prevents the initial Vault allocation from being mistaken for a newly funded player liability.

## 6. Security boundaries

- No direct segment-to-segment transfer. Game Treasury sends only to the fixed Vault; the Vault forwards only to fixed Player Protection.
- No arbitrary caller parameters. Settlement amount and player wallet come from the finalized on-chain Game Treasury record.
- No owner discretion over a player's payable amount. The Vault owner cannot rewrite settlement records or call a generic release function to manufacture liabilities.
- No unfunded liabilities. Player Protection records a liability only after exact AUC has arrived in the same transaction.
- No double funding. Settlement IDs and source round IDs are unique and consumed once.
- No double counting. Game obligation decreases exactly when Player Protection liability and reserve balance increase.
- No reuse of initial segment budgets. This is a distinct, narrow settlement handoff; it cannot alter one-time Vault budget counters.
- No claim-signing privilege. The game settlement controller cannot claim for players; the claim signer cannot fund or create liabilities; neither is a Vault owner or token owner.
- No routine founder/admin approval. The finalized and funded liability becomes automatically claimable under the separate player claim policy.
- No deposit conflation. Wallet deposits need a separate verified-deposit funding path, unique deposit reference and finality policy.
- No hidden recovery shortcut. No arbitrary sweep, owner-selected recipient, owner-set payable amount, emergency bypass or token rescue function is introduced.

## 7. Failure and pause behavior

- Any failure in the Game Treasury callback, Vault balance delta, Vault-to-reserve transfer, Player Protection accounting call, duplicate check or solvency invariant reverts the whole transaction.
- A revert leaves the original Game Treasury obligation intact and creates no Player Protection liability.
- A timeout or RPC error is not proof of failure. Reconcile canonical chain state and transaction receipt before retrying.
- If Game Treasury exposure accounting is unavailable or inconsistent, reject new wagers and do not finalize a payable handoff until reconciled.
- If Player Protection is underfunded or its actual/accounted balances disagree, reject new liability funding and new wagers that could create further exposure; preserve existing player liabilities.
- A claim-service outage must not erase a funded liability. It remains unpaid until the automatic claim path is restored and safely retried.
- Pause scopes must be explicit. Pausing new game rounds must not silently erase or reclassify existing funded player claims.

## 8. Required tests before implementation can be enabled

### Positive path

- One finalized settlement transfers the exact amount Game Treasury -> Vault -> Player Protection and creates one matching player liability.
- Recipient and amount are taken from the immutable finalized round record, not the caller.
- Game Treasury obligation decreases by exactly the amount funded; Player Protection liability and accounted balance increase by exactly the same amount.
- A player can subsequently claim the funded liability without founder or routine admin approval under the separate claim tests.

### Authorization and replay

- Non-Game-Treasury callers cannot invoke the Vault handoff.
- Game Treasury callback rejects every caller except the fixed Vault.
- Player Protection rejects every caller except the fixed Vault.
- Wrong source segment, wrong Vault, wrong token, wrong player, zero amount and unknown settlement IDs revert.
- Duplicate, already-funded, void, expired, disputed or non-final settlements cannot be funded twice.
- A caller cannot substitute another player wallet or a different amount.
- A caller cannot finalize a round by submitting a win flag, outcome, randomness result or payout amount; the contract requires the selected verifiable proof path.
- A settlement executor can trigger funding only after on-chain finality and cannot edit the stored round or liability fields.
- If funding is permissionless, unrelated callers can trigger only the exact stored obligation; if a restricted executor is unavoidable, its role cannot create/finalize rounds or change payout terms.
- A reorg before the configured finality threshold, invalid randomness proof, expired request or unresolved void state cannot create a payable liability.

### Atomic rollback

- Force the Game Treasury transfer to fail; no state changes persist.
- Force Vault's exact balance-delta check to fail; no state changes persist.
- Force Vault-to-Player-Protection transfer to fail; no state changes persist.
- Force Player Protection liability recording to fail; all transfers and Game Treasury state changes revert.
- Force a reserve solvency or accounted-balance mismatch; no liability is created and the Game obligation remains intact.
- Reentrancy attempts cannot duplicate funding or corrupt counters.

### Concurrency, fuzzing and reconciliation

- Concurrent funding attempts for the same settlement cannot double-fund.
- Concurrent different settlements cannot overdraw Game liquidity or Player Protection capacity.
- Fuzz round finalization, funding, claim, cancellation, pause and retry sequences; every obligation exists in exactly one segment at every completed transaction boundary.
- At a canonical block, token balances, segment accounting counters, unique settlement IDs, events and off-chain projections reconcile exactly.
- A dropped/replaced transaction, RPC timeout or reorg cannot cause duplicate funding or premature liability release.

## 9. Unresolved dependencies — do not guess

Before Solidity implementation, specify and review:
1. The authoritative game settlement record and proof/finality model, including randomness source and void/timeout rules.
2. The exact stake custody model and how player stake principal is separated from free Game liquidity.
3. The immutable paytable version, maximum exposure and payable amount calculation.
4. The agreed 7% incoming / 7% winnings / 93% player allocation calculation bases, order, rounding and jackpot carve-out.
5. The approved Game operating buffer and Player Protection buffer.
6. Settlement-controller authority, key isolation, rate limits, revocation, rotation and incident response.
7. Deposit-backed liability funding as a separate flow.
8. Independent smart-contract, game-math and backend review.

No numerical fee, buffer, odds, budget or payout formula is invented by this specification.

## 10. Current implementation status

- `AureonTreasuryVault.fundPlayerSettlement` implements the atomic finalized-game-payout handoff; `AureonPlayerProtectionReserve.recordFundedClaim` records the funded obligation and `claim` pays the frozen wallet once.
- `AureonGameTreasury` maintains protected stake principal and checks finalized payable terms, but the game controller still documents custody and randomness as trusted integration boundaries and is not production wagering infrastructure.
- Deposit-backed liability funding, full per-player accounting/buffers, withdrawal-fee calculation, claim signer/relayer, production backend reconciliation, jackpot and company payout paths remain incomplete.
- Existing Supabase game and withdrawal paths remain DEMO_AUC-only.
- Nothing is deployed to Sepolia or Mainnet. This design does not authorize deployment or real-value use.

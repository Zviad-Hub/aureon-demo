# AUREON Game Treasury — Settlement and Liquidity Gate

Status: **DESIGN ONLY — CURRENT GAME REMAINS DEMO_AUC**

## What exists today

The current game backend uses Supabase and a server-side game-round settlement RPC. The current settlement function:
- accepts only the demo stake values configured in the database;
- locks the player's DEMO_AUC account row before charging;
- stores a unique round ID and returns the original result on a retry;
- writes the stake debit and win credit to the demo ledger in the same database transaction;
- enforces the current demo maximum-win bound.

The current Edge Function generates the demo grid on the server and computes a virtual-credit result. This is useful for the existing demo, but it is not a verifiable on-chain random process and does not prove that a real AUC reserve has funds.

The house ledger explicitly labels movements as DEMO_AUC. It is not real revenue, not a cash balance and not evidence of assets held in a wallet. Preserve this boundary.

## Rules before a real AUC game can be enabled

1. **Separate asset accounting.** DEMO_AUC and AUC must never share a spendable balance or an ambiguous ledger entry. Every record must identify chain ID, token contract, decimals, wallet, game configuration version and asset namespace.
2. **Provable game outcome.** Do not rely on a browser RNG or an ordinary server RNG while describing the game as independently verifiable. Select and audit a verifiable randomness design (for example, a suitable VRF service or a carefully reviewed commit-reveal protocol), including failure, timeout and fallback behavior.
3. **Deterministic paytable.** Publish and version the exact symbol probabilities, paylines, joker substitution rules, payout multipliers, maximum payout, rounding and void-round conditions. Independent reviewers must be able to reproduce every outcome.
4. **Liquidity before wager.** Before accepting a wager, reserve the worst-case payable exposure for that round. The available Game Treasury balance after existing reservations must cover the new exposure. If not, reject the wager before taking player funds.
5. **Atomic settlement.** A round ID can settle once. A retry returns the same recorded result. A different player, stake, game version or outcome for the same ID must be rejected.
6. **Player destination.** Any payable win is bound to the player's verified wallet before the round starts. A later wallet change cannot redirect an already-open round.
7. **Separate liabilities.** A winning amount becomes a confirmed Player Protection liability only after the result is final and all accounting rules have been applied. The Game Treasury must not directly spend Player Protection funds.
8. **No cross-segment borrowing.** Game Treasury cannot use Jackpot, Player Protection or Company balances to cover a game round. Each segment's own rules and available balance are authoritative.
9. **Pause conditions.** Stop new wagers on reserve underfunding, randomness-provider failure, signer/key compromise, accounting mismatch, chain reorganization beyond policy, or settlement invariant failure. Do not silently change payout odds or caps to recover.
10. **Independent review.** Unit, integration, invariant and fuzz tests, independent game-math/RNG review, smart-contract audit and legal review are launch gates.

## Suggested on-chain round authorization shape

A future settlement authorization should bind at least:
- chain ID and Game Treasury contract address;
- unique round ID and game/paytable version;
- player account ID reference (non-sensitive opaque ID) and verified wallet address;
- exact stake and exact payout in AUC base units;
- the randomness proof or verifiable outcome reference;
- round creation and expiry times;
- a unique nonce and one-time settlement marker.

The contract must reject replay, wrong-chain, wrong-contract, expired, mismatched-wallet, over-cap and underfunded settlement. The player payout must go only to the wallet bound before the round began. A backend signature alone does not make an outcome fair; it only authenticates the backend's statement. Randomness and payout calculation need independent verification.

## Exposure accounting

Maintain separate values for:
- liquid AUC in Game Treasury;
- maximum payout exposure reserved for open rounds;
- finalized but unpaid game obligations;
- amounts already paid;
- any operational buffer formally approved by policy.

A new wager is accepted only if free liquidity after all existing reservations covers its maximum possible payout. Settlement releases the round's reservation exactly once and converts any payable win into a separately tracked player liability. A voided or expired round must have a deterministic, auditable refund rule.

Do not assume the whole 100,000,000 AUC supply is available for game liquidity. The Vault's locked reserve, Player Protection, Jackpot and Company segments are not interchangeable balances.

## Economics remain a separate gate

The agreed 7% company share from incoming stakes and 7% from winnings, 93% player allocation, proposed 1% jackpot allocation from the company share, and separate 1% withdrawal fee are not yet a complete formula. The contract must not encode them until calculation bases, order, voids/refunds, rounding and 24-hour accounting-cycle semantics are formally specified.

## Current implementation boundary

The Game Treasury contract is currently only a locked-balance segment shell. The existing Supabase round settlement remains DEMO_AUC-only. No AUC wager, AUC win, real player claim, game signer, VRF integration or on-chain settlement is enabled.

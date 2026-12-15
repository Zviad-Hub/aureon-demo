# AUREON Jackpot Treasury — Funding, Eligibility and Verification Rules

Status: **DESIGN ONLY — NO JACKPOT PAYOUT OR RANDOMNESS VERIFIER IS IMPLEMENTED**

## Purpose and hard boundary

Jackpot Treasury is a separately funded AUC segment. It is not game liquidity, player-withdrawal backing, Company Treasury, or a general promotional wallet. A jackpot award may be paid only from funds earmarked for that specific prize and only after every published condition is verified.

The current `AureonJackpotTreasury.sol` is a locked-balance shell. It has no award, claim, signer, randomness, or transfer function. This document does not authorize deployment or real-value play.

## Prize registration before promotion

Before a jackpot is advertised or becomes eligible, publish and record:
- unique prize ID and campaign/version;
- exact AUC amount or maximum award, plus the funding transaction;
- funding address and on-chain earmarked balance;
- eligible game, paytable and rules version;
- qualifying symbol/combination and any minimum stake or other eligibility condition;
- odds/probability methodology and the independent game-math review;
- start/end conditions, expiry and treatment of unclaimed prizes;
- maximum number of awards and aggregate campaign cap;
- claim window, verification process and expected settlement timing.

A promotion must be fully funded before it starts. Do not advertise an unfunded prize, imply a guaranteed win, or increase the prize/cap after play begins. Any change must create a new published campaign version and apply prospectively.

## Randomness and result evidence

The game must use a randomness design that is independently verifiable and resistant to operator manipulation, such as an appropriately integrated verifiable randomness service or a reviewed commit/reveal protocol with defined failure handling.

The evidence for an award must bind at least:
- chain ID and game contract / authorized game deployment;
- unique round ID and campaign/prize ID;
- player wallet and game/paytable version;
- stake and exact qualifying outcome;
- randomness request/fulfilment reference and proof;
- result timestamp/block reference and unique claim ID.

A database row, screenshot, browser event, or administrator assertion alone is not proof of a qualifying result. The on-chain verifier must validate the authorized game source and the randomness/result evidence, or a separately reviewed authorization protocol must define its trust assumptions and limits.

## Administrative verification — not winner selection

The administrator may:
- inspect the evidence and campaign rules;
- confirm that the result matches the pre-published eligibility rules;
- approve or reject the evidence with a reason recorded in an auditable log.

The administrator must not:
- choose or substitute a winner;
- change randomness, the result, odds, qualifying combination or prize amount after the round;
- redirect payment to an arbitrary address;
- use jackpot funds for another segment or company purpose.

Approval is a verification gate only. It must not let an administrator fabricate a winning result or bypass the contract's proof checks. A rejected claim must retain its evidence and reason for audit.

## Claim and payment requirements

Before coding a payout path, specify and test:
1. one-time prize earmarking and accounting per prize ID;
2. a fixed recipient equal to the player's independently verified wallet;
3. unique claim IDs, nonce / replay protection, expiry and chain binding;
4. proof validation against the authorized game and randomness source;
5. admin verification with role separation and auditable reason;
6. atomic state update and ERC-20 transfer, so a failed transfer does not mark a prize paid;
7. pause, expiry, cancellation and dispute procedures that cannot redirect funds;
8. protection against duplicate rounds, duplicate claims, reentrancy and over-awards;
9. reconciliation of campaign liabilities against actual Jackpot Treasury balance.

The maximum aggregate payable amount for a campaign must never exceed its prefunded earmark. Unclaimed or expired funds must not automatically become Company or Game Treasury funds; any later disposition requires a separately specified, transparent and authorized process.

## First-year promotional policy

Promotional jackpots may be considered during the first year only when:
- the full prize pool is funded before launch;
- rules, odds, eligibility, cap and claim deadline are public;
- the result is independently verifiable;
- the campaign is affordable without touching Player Protection or operational liquidity;
- the game and legal reviews permit the promotion;
- the required admin evidence review is completed before payment.

A promotion is optional and may be postponed or cancelled before play begins if its published cancellation terms allow it. Do not promise that promotions will occur on a fixed schedule.

For the precise campaign buckets, reservation transitions, surplus equation and reallocation restrictions, see [Jackpot Campaign Accounting and Reallocation Gate](./AUC_JACKPOT_CAMPAIGN_ACCOUNTING_AND_REALLOCATION.md).

## Implementation gates

Do not enable jackpot payouts until:
- randomness and game-math designs have independent review;
- campaign registration and earmark invariants are implemented;
- proof validation and role separation are tested;
- duplicate / replay / expiry / wrong-recipient / over-cap / failed-transfer tests pass;
- the game, backend and contract agree on a single canonical round and claim identifier;
- security and jurisdictional legal reviews are complete.

**Current state:** funds cannot be paid out by the segment shell. No jackpot is live, funded, or claimable merely because this design exists.

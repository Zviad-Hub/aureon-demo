# AUREON Jackpot Treasury — Campaign Funding and Reallocation Accounting

Status: **DESIGN SPECIFICATION ONLY — NO CAMPAIGN LEDGER, CLAIM, PAYOUT OR REallocation FUNCTION IS IMPLEMENTED**

## 1. Purpose and boundary

This specification defines how Jackpot Treasury must account for campaign commitments, candidate wins, approved unpaid awards, paid awards and any future surplus calculation. It complements:

- `AUC_JACKPOT_TREASURY_RULES.md`
- `AUC_JACKPOT_CAMPAIGN_STATE_MACHINE.md`
- `AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md`

The current `AureonJackpotTreasury.sol` is a locked-balance shell. It has no campaign ledger, award verifier, claim, payout or outbound transfer function. Therefore its reallocation-eligible surplus is **zero**, regardless of its token balance. This document authorizes no deployment, promotion or real-value play.

Jackpot funds remain isolated from Game Treasury, Player Protection Reserve and Company Treasury. No segment may silently borrow from another.

## 2. Canonical accounting buckets

All values are integer AUC base units. The accounting must be maintained both per campaign and as an aggregate treasury ledger.

For each campaign, record:

- `E`: original confirmed campaign earmark. This is immutable after activation.
- `U`: uncommitted campaign capacity still available for future qualifying awards.
- `P`: amounts reserved for approved, unpaid claims, including submitted/in-flight payments until finality is confirmed.
- `D`: paid and finalized awards.
- `C`: remaining campaign commitment, defined as `U + P`.

The invariant is:

`U >= 0; P >= 0; D >= 0; U + P + D <= E`

The unspent amount `E - P - D - U` may exist only where the campaign terms explicitly permit a portion of the original earmark to be released after a verified close/cancellation; it must not disappear through an accounting shortcut. Before campaign closure, the full remaining commitment `C = U + P` remains encumbered.

### No double counting

A qualifying award moves its exact amount atomically from `U` to `P`. It does **not** increase total commitment `C`. A finalized payment reduces `P` and the treasury token balance by the same amount; it does not create new free capacity. A candidate, proof-verification or admin-review record is not yet a payable liability and must not reserve funds until the award is approved and its claim reservation is created.

For aggregate treasury accounting, define:

- `J`: actual AUC token balance held by Jackpot Treasury.
- `U_total`: sum of uncommitted capacity still reserved under all active/closing campaigns.
- `P_total`: sum of all approved unpaid awards, including reserved and in-flight claims.
- `R`: pending outgoing reallocation reservations (future feature only).
- `B`: any formally approved Jackpot operating/solvency buffer, if one is later adopted.

Then:

`eligibleSurplus = max(0, J - U_total - P_total - R - B)`

Because `P_total` is already included in each campaign's `P`, it must be counted exactly once. Do not also subtract a second generic “unpaid awards” bucket. Likewise, pending claims are included in `P_total` until paid or safely released after chain reconciliation.

The formula is a future eligibility test, not an enabled feature. Until campaign and payment accounting exist, are independently reviewed and are proven consistent with the on-chain balance, set eligible surplus to zero and reject every outgoing reallocation request.

## 3. Funding and activation gates

A campaign may become ACTIVE only after all of the following are true:

1. A unique campaign ID and immutable version are registered.
2. The exact AUC earmark is transferred into Jackpot Treasury and confirmed on the selected chain under the required finality policy.
3. The earmark is attributed to that campaign in the authoritative ledger; the sum of all campaign commitments cannot exceed the actual treasury balance after existing commitments and buffer.
4. The campaign's maximum aggregate award, maximum award count, prize schedule, expiry and claim terms are fixed.
5. The eligible game deployment, paytable version, qualifying outcomes and randomness protocol are identified.
6. The public rules, odds methodology, start/end conditions and cancellation/expiry terms are published and content-hashed.
7. Independent game-math and security review gates required for that campaign are complete.

Funding must precede public promotion and eligible play. A database entry or promise to fund later is not funding. Direct donations or later deposits do not silently raise a published prize, odds or campaign cap. A change requires a new version and applies prospectively.

A campaign must be rejected or paused if actual balance, earmark ledger and outstanding award records do not reconcile exactly.

## 4. Award transitions and money movement

The accounting transitions must be atomic and idempotent:

- `CANDIDATE`: evidence suggests a qualifying result; no money is reserved.
- `PROOF_VERIFIED`: authorized game and randomness evidence validates; no money is yet payable.
- `ADMIN_REVIEW`: reviewer checks only whether evidence meets the pre-published terms.
- `APPROVED`: award amount and verified player recipient are frozen.
- `CLAIM_RESERVED`: atomically move amount from campaign `U` to `P`, assign unique claim ID and prevent replay.
- `SUBMITTED`: payment transaction is in flight; amount remains in `P`.
- `PAID`: after chain finality and receipt verification, reduce `P` and record `D` by the same amount.
- `REJECTED` / `EXPIRED`: release a reservation only after proof that no payment succeeded and the claim is not in flight.
- `DISPUTED`: keep the amount reserved in `P` until a documented resolution.

A timeout, dropped transaction, RPC error or backend failure is not proof of failed payment. Never release a reservation or retry payment until the original transaction and on-chain claim state have been reconciled. If a token transfer fails atomically, the state change must revert with it.

The recipient is the player's independently verified wallet frozen into the validated result/claim. Admin approval must not accept an arbitrary replacement address. Payment must be replay-protected and idempotent.

## 5. Prize tiers and game-result policy

The product direction is that jackpots arise from the game's symbol/combination logic, not from a separate random draw. The prize schedule should distinguish four proposed prize funds/tiers, with increasingly difficult qualifying combinations corresponding to larger awards. A single Joker by itself is not sufficient to qualify for a jackpot.

This is a design constraint, not a finalized paytable. Do not invent or hardcode:
- the four tier names or exact AUC amounts;
- qualifying symbol combinations or minimum stakes;
- probability/odds, hit frequencies or expected campaign cost;
- the allocation split among the four prize funds;
- campaign award count or aggregate cap.

Those values require a mathematically verified paytable, simulation, affordability analysis and explicit founder decision. The randomness protocol must ensure that neither the operator nor an administrator can choose, predictably alter or reroll outcomes.

The first-year promotional direction remains optional: only modest, affordable, fully prefunded campaigns may be considered. Each promotion must publish eligibility, odds methodology, cap, claim deadline and verification rules before play. No fixed promotional schedule or guaranteed win should be advertised.

## 6. Administrative verification and separation of duties

Admin review is an evidence-verification gate, not winner selection. The reviewer may approve or reject evidence with a recorded reason. The reviewer must not create a result, alter the game outcome, change the prize, change odds, substitute a recipient, bypass proof validation or exceed earmarks.

The game-result/randomness authority and the admin reviewer should be separate roles. Reviewer identity, timestamp, decision, reason code and evidence hash must be immutable and auditable. A rejected claim remains in the audit history; appeal creates a linked resolution record rather than silently overwriting the rejection.

## 7. Future reallocation eligibility

Jackpot funds committed to active or closing campaigns are not surplus. The following are always excluded:

- `U_total`: remaining prize capacity reserved for future eligible outcomes;
- `P_total`: approved unpaid awards, including claims in flight;
- `R`: amounts already reserved for another pending outgoing request;
- `B`: an approved buffer, if policy later requires one.

Only after a campaign is fully closed, all claim windows and disputes are resolved, every payment is reconciled, and its remaining uncommitted amount has been explicitly released under its published terms may that amount cease to be campaign-committed. Any subsequent reallocation still requires the founder-approved Vault process: 48-hour normal delay or 10-minute emergency delay, with the 1,000,000 AUC emergency maximum per request. The emergency path must never bypass earmarks, unpaid awards, reconciliation, pause state or eligibility checks.

The current implementation has no segment-to-Vault return function and no campaign accounting. Therefore no Jackpot Treasury outgoing transfer or reallocation is currently possible. A future implementation must atomically return funds from the source segment to the Vault and forward the exact amount to the destination; it must revert as a whole if either leg fails. No direct segment-to-segment transfer is allowed.

## 8. Required invariants and tests before implementation

Unit, integration, invariant and fuzz tests must prove:

- campaign activation fails unless the full earmark is funded and confirmed;
- aggregate campaign commitments plus buffer never exceed actual Jackpot Treasury balance;
- campaign terms, odds, qualifying outcomes and caps cannot change after activation;
- four-tier schedule cannot pay a one-Joker-only result;
- candidate/proof/admin-review states do not create payable liabilities prematurely;
- award reservation atomically moves `U` to `P` without increasing total commitment;
- reserved plus paid amounts never exceed the campaign earmark or aggregate cap;
- maximum award count cannot be exceeded under concurrent claims;
- duplicate rounds, proofs, claim IDs and nonces cannot pay twice;
- admin cannot fabricate outcomes, alter recipient or bypass proof checks;
- failed transfers roll back payment state;
- dropped/replaced transactions and reorganizations do not cause double payment or premature reservation release;
- rejection, expiry, cancellation and dispute transitions preserve the accounting invariant;
- no active campaign earmark, unpaid award or pending reservation is eligible for reallocation;
- after campaign close, only explicitly released uncommitted funds can be considered;
- any reallocation obeys the delay, emergency cap, pause, source eligibility and destination capacity rules;
- treasury balance, campaign ledger, claim ledger and on-chain events reconcile after every operation.

## 9. Explicit open decisions

Before coding, the founder and independent reviewers must settle the exact four prize tiers, combination rules, prize amounts, odds, minimum stakes, campaign caps, award counts, expiry rules, any Jackpot buffer, randomness provider/protocol, admin role model and treatment of unused funds after campaign close. These are not to be inferred from test fixtures or marketing language.

**Current state:** no jackpot campaign is registered or active; no AUC jackpot payout is implemented; no jackpot funds are currently reallocation-eligible. The contract remains a locked-balance shell.

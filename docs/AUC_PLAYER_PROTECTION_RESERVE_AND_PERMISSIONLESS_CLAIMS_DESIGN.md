# AUREON AUC — Player Protection Reserve and Permissionless Claims Design

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **DESIGN SPECIFICATION ONLY — NOT IMPLEMENTED, AUDITED, OR DEPLOYED**

This document defines the intended safety properties for paying already-funded player winnings. It does not activate claims, select a fee policy, or authorize token movement. The current `AureonPlayerProtectionReserve` remains a locked shell: it has no liability ledger or payout path.

## 1. Goals and non-goals

### Goals

- A finalized, funded player entitlement must be payable to the player's bound wallet without founder OKX approval or routine administrator approval.
- A claim must be backed by a liability created through the trusted settlement path, not by an amount or recipient supplied by a caller.
- Each funded entitlement can be paid at most once.
- Player liabilities remain distinct from the reserve's token balance and from funds available for reallocation.
- Funding and liability creation must be atomic: either both happen, or neither happens.

### Non-goals

- This design does not decide how a game result becomes valid; randomness, round finality and dispute policy remain separate gates.
- It does not implement player stake custody, principal refunds, jackpot claims, company withdrawals or a relayer.
- It does not choose whether the player pays gas or whether a sponsored relayer is used.
- It does not decide the 1% withdrawal/network fee basis, payer, rounding or collection mechanism.
- It is not legal, financial, security-audit or production-launch approval.

## 2. Accounting vocabulary

The implementation must expose separate, auditable values. Do not collapse these into one “balance”.

- **Reserve token balance (P):** actual AUC held by Player Protection Reserve, read from the token contract.
- **Funded liability (L):** sum of unpaid, finalized player entitlements recorded by the reserve.
- **Claimable amount:** the unpaid amount attached to one specific player entitlement after all funding checks pass.
- **Claimed amount:** cumulative amount successfully transferred against liabilities. It is monotonic and never decremented.
- **Pending outgoing claim (C):** amount reserved by any asynchronous claim execution design. If claims are synchronous atomic transfers, this should remain zero.
- **Pending source-side reallocation (R):** reserve funds already committed to leave through an approved treasury process but not yet completed.
- **Solvency buffer (B):** a policy-defined reserve cushion. Its value and change authority must be frozen before implementation.
- **Available surplus:** only the amount remaining after liabilities, pending commitments and buffer are protected.

Required solvency invariant:

`P >= L + C + R + B`

A stricter operational view may reserve additional gas/operating amounts, but must name them separately. Direct token donations increase P; they do not create player liabilities or claim rights.

## 3. Liability creation — trusted funding path only

A liability may be created only by the eventual atomic settlement route:

1. A round result passes the separately specified authorization, randomness and finality gates.
2. Game Treasury computes the exact payable amount under a frozen paytable/version.
3. The trusted funding adapter transfers the exact amount through the approved Vault route into Player Protection Reserve.
4. In the same EVM transaction, Player Protection records the corresponding liability against the immutable player identity and bound wallet.
5. The round ledger marks the payable obligation as funded in that same transaction.

If any step reverts, the entire transaction must revert. There must be no intermediate state where the round is marked funded but reserve liability is absent, or vice versa.

The reserve must reject:
- funding instructions with an arbitrary caller-selected recipient;
- caller-selected amounts not proven by the settlement record;
- duplicate funding identifiers;
- funding for an unknown, non-finalized, disputed or cancelled round;
- mismatched player identity, wallet, token or round version;
- amounts that fail exact token balance-delta checks.

The source settlement record must be immutable or version-bound. A mutable backend database alone is not sufficient authority for on-chain claims.

## 4. Claim authorization and payout

### Required model

- Each liability record has a unique claim/funding ID, immutable player reference, bound wallet, gross funded amount, amount already paid and terminal status.
- A claim call identifies the liability record. It does not provide a payout wallet or a new amount.
- The reserve derives recipient and remaining amount exclusively from the stored record.
- The recipient is the wallet bound when the entitlement was funded. Changing a login email or backend profile must not silently change the on-chain recipient.
- Only the recorded player wallet may directly initiate a claim under the initial simple design. A future relayer may submit a claim only if the authorization is cryptographically bound to the exact claim ID, chain, reserve contract, token, recipient, amount, nonce and deadline.
- No owner/admin signature, manual approval queue or founder OKX confirmation is required for an ordinary finalized funded claim.
- Anyone may be allowed to relay a valid signed claim, but the recipient and amount remain fixed by the liability record and signature.

### Transfer safety

The implementation must use checks-effects-interactions and a reentrancy guard. Before transferring, it must mark the claim as consumed or reduce the recorded unpaid amount; a failed transfer must revert the state change atomically.

Use SafeERC20-style checked transfers and verify exact reserve balance decrease and recipient balance increase. The supported AUC token is intended to be a standard non-rebasing, non-fee-on-transfer ERC-20. Unexpected balance deltas must revert rather than silently underpay or desynchronize liabilities.

A successful claim:
- transfers no more than the recorded unpaid entitlement;
- pays only the bound wallet;
- updates liability and claimed totals exactly once;
- emits an event containing claim ID, player reference, recipient and amount;
- cannot be replayed, duplicated or redirected.

For a synchronous claim, avoid a separate PENDING state unless there is a real asynchronous execution mechanism. A minimal state machine is **FUNDED/CLAIMABLE → CLAIMED**. If a later relayer queue is introduced, specify PENDING → EXECUTED/RETRYABLE/FAILED with explicit expiry and retry rules; a retry must never cause a second transfer.

## 5. Fee policy is deliberately unresolved

The previously discussed 1% withdrawal/network fee is separate from AUREON's 7% company share. This design does not decide:
- whether the 1% is paid on top by the claimant, deducted from the gross entitlement, or paid by a sponsor;
- whether it is a network-cost reimbursement or a protocol fee;
- rounding, minimums, dust and destination;
- whether a fee is charged on-chain or outside the claim transfer.

Do not silently reduce a funded player liability by a fee. The safest accounting baseline is to record the full gross entitlement as L and settle any separately approved fee policy as an explicitly named, separately accounted amount. Freeze the policy and test examples before coding.

## 6. Reallocation and owner boundaries

Player Protection funds are not free treasury surplus. A reallocation may use only:

`max(0, P - L - C - R - B)`

Any reallocation must be separately authorized by the treasury's fixed segment policy and must reserve the amount before execution. It must never:
- sweep funds needed for player liabilities;
- alter or erase a player's liability;
- redirect an existing claim;
- let an owner choose a claim amount or recipient;
- use an emergency Vault route as a substitute for player claims.

No owner seizure or arbitrary-recipient rescue function should exist. If an emergency pause is included, its scope and maximum duration must be explicit. A pause must not erase liabilities or permanently trap already-funded claims without a documented, testable recovery path. Whether claims remain enabled during a pause is an unresolved policy gate, not an implicit default.

## 7. Required invariants

The eventual contract and tests must establish at least:

1. `totalUnpaidLiability <= actualReserveBalance` at every externally observable completed transaction.
2. `actualReserveBalance >= totalUnpaidLiability + pendingClaims + pendingReallocation + buffer` whenever the reserve reports itself solvent.
3. The sum of per-claim unpaid amounts equals the aggregate unpaid liability.
4. A claim cannot exceed that record's funded unpaid amount.
5. Each claim ID can be funded only once and paid only once.
6. Claimed total is monotonic.
7. A claim recipient is always the stored player wallet; no caller can redirect it.
8. Failed token transfer reverts all claim-state changes.
9. Reentrant callbacks cannot claim twice or corrupt aggregate totals.
10. Direct donations do not create claims.
11. Reallocation cannot reduce protected assets below liabilities plus commitments plus buffer.
12. Atomic settlement either creates both the exact reserve balance increase and matching liability, or creates neither.
13. Duplicate, stale, wrong-chain, wrong-contract, wrong-wallet and replayed relayer authorizations are rejected.
14. Concurrent claims against distinct records cannot spend the same reserve funds or violate aggregate solvency.

## 8. Adversarial test matrix

| Scenario | Required result |
|---|---|
| Unknown claim ID | Revert; no state change |
| Zero or malformed funding | Revert |
| Duplicate funding ID | Revert |
| Wrong player/wallet/round binding | Revert |
| Non-finalized, disputed or cancelled round | Funding rejected |
| Funding transfer succeeds but liability write fails | Entire transaction reverts |
| Liability write succeeds but transfer fails | Entire transaction reverts |
| Claim by unrelated wallet | Reject unless a valid narrowly scoped relayer authorization is supplied |
| Caller supplies a different recipient | Impossible by interface or rejected |
| Caller supplies an excessive amount | Impossible by interface or rejected |
| Duplicate claim / replay | Revert; no second payout |
| Reentrant token callback | No duplicate payout or accounting corruption |
| Token returns false or reverts | Claim state rolls back |
| Fee-on-transfer or unexpected balance delta | Revert |
| Reserve underfunded | No partial or overcommitted claim |
| Two claims execute concurrently | Both succeed only if aggregate solvency remains true; otherwise later execution safely reverts |
| Direct donation | Balance rises; liability unchanged |
| Reallocation with insufficient surplus | Revert |
| Pause active | Exact documented pause policy enforced; liabilities remain intact |
| Relayer signature wrong chain/contract/nonce/deadline | Reject |
| Relayer retry after success | Reject without second transfer |
| Decimal/rounding boundary | Exact integer arithmetic; no silent dust loss |

Add fuzz/property tests for aggregate liability equality, monotonic claimed totals, exact recipient binding, reserve solvency and arbitrary claim execution ordering.

## 9. Implementation gates

Do not implement payout code until all are true:

- [ ] Stake custody and principal/refund liabilities are frozen and kept separate from winnings.
- [ ] Round authorization, randomness proof and finality rules are specified.
- [ ] Exact settlement funding adapter and atomic Vault route are designed and tested.
- [ ] Player identity ↔ wallet binding and wallet-change policy are specified.
- [ ] Gross/net fee policy, gas payer and rounding are frozen.
- [ ] Buffer and reallocation policy are frozen.
- [ ] Pause and recovery behavior is frozen.
- [ ] Adversarial and invariant test plan is implemented and passing.
- [ ] Independent security review is completed before real-value deployment.

## 10. Current status

This is an architecture and test specification only. The Player Protection contract remains a locked shell. There is no on-chain player liability ledger, claim function, relayer, withdrawal execution or production payout. No AUC token is deployed or minted. Ordinary withdrawals are a target requirement, not an active feature.

# AUREON Vault Pause and Recovery Gate — Implementation Specification

Status: **DESIGN ONLY — NOT IMPLEMENTED; SINGLE FOUNDER OKX OWNER**

## 1. Current behavior and risk

The Vault currently exposes `emergencyPause()` and `resumeAfterReview()`, both controlled by the same owner. The pause blocks Vault requests and executions, but it does not pause the game, player claims, jackpot, company withdrawals or backend signers. The name `resumeAfterReview` does not enforce a review.

AUREON's approved ownership model is one founder-controlled OKX wallet. No multisig, extra signer wallet or on-chain co-approval threshold is planned.

## 2. Required future behavior

- The founder's OKX wallet remains the sole owner and sole wallet required to authorize owner-controlled recovery.
- An incident review must be completed before the founder authorizes resumption. The review may be performed by qualified independent technical reviewers off-chain; they do not become contract owners or transaction signers by doing so.
- Recovery must be scoped to affected domains. Resuming Vault releases must not automatically resume game wagers, claims, jackpot or company withdrawals.
- If implemented, a timelock should delay execution of the exact recovery action after the founder submits it. It must not add another signer or bypass the founder's approval.

## 3. Recovery evidence

Each recovery action should bind:
- monotonically increasing proposal ID;
- affected pause domain(s);
- incident ID (`bytes32`);
- hash of the off-chain incident report and evidence bundle;
- hash/version of the reconciliation report;
- exact contract addresses and code/version references reviewed;
- founder proposer/authorizer address;
- creation time and earliest execution time;
- status: proposed, executed, cancelled or expired.

No private player data or secrets belong on-chain; publish only hashes and non-sensitive references.

## 4. Timing and execution

A 24-hour recovery delay is a proposed safety default, not an approved founder timing decision. Pause should be immediate. A founder-authorized recovery action should execute only after its exact delay, with unchanged evidence and reconciliation hashes. The founder may cancel before execution; any material change requires a new proposal and a new delay.

A delay never substitutes for solvency, key security, fixes, independent technical review or reconciliation.

## 5. Mandatory recovery checklist

Before the founder authorizes resume:
1. identify affected domains and incident start/end;
2. secure the OKX account and rotate any compromised backend keys;
3. verify chain ID, contract addresses, runtime code hashes, owners and roles;
4. reconcile Vault and every segment balance against append-only ledger events;
5. reconcile open rounds, max exposure, unpaid player liabilities, claim reservations, submitted payouts, jackpot earmarks/awards and company obligations;
6. confirm Player Protection liabilities remain fully covered plus approved buffer;
7. confirm Game exposure and pending settlements remain reserved;
8. confirm jackpot campaign earmarks and approved unpaid awards remain funded;
9. confirm pending withdrawals and reallocation reservations are not double-counted;
10. run incident-specific regression and invariant tests;
11. obtain independent technical review evidence;
12. publish the non-sensitive recovery report and bind its hash to the proposal.

If any check fails or is incomplete, the affected domain remains paused.

## 6. Scope and invariants

- No additional owner, signer or multisig approval is introduced.
- Resuming Vault releases must not resume game wagers, claims, jackpot or company withdrawals automatically.
- Each pause domain has an independent state and resume decision.
- Resume never changes historical game results, claims, paytables, campaign rules or liabilities.
- No pause or recovery action can move AUC between segments.
- No owner sweep, generic release or emergency bypass is introduced.
- Existing pending Vault requests must be explicitly reviewed; do not silently execute them on resume.
- Already-finalized player liabilities remain liabilities during an incident.

## 7. Required tests

- Only the founder owner can authorize recovery.
- Unauthorized EOA and former owner cannot resume.
- Wrong incident/evidence/reconciliation hash fails.
- Execution before the configured delay fails at the exact boundary.
- Cancelled, expired or executed proposals cannot be replayed.
- A changed report requires a new proposal and delay.
- Resume of one domain does not resume another.
- Pending requests and financial reservations remain invariant through pause/proposal/cancel/execute.
- Reorg, duplicate event, backend-key rotation and interrupted recovery scenarios are tested.

## 8. Implementation gate

Do not add multisig or extra signer wallets. Implement only a founder-authorized, time-delayed and evidence-bound recovery process after its security model and tests are independently reviewed. The current Solidity contract remains unchanged by this specification.

This document does not change the current Solidity contract.

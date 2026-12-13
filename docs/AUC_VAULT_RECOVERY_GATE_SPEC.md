# AUREON Vault Pause and Recovery Gate — Implementation Specification

Status: **DESIGN ONLY — NOT IMPLEMENTED; CURRENT OWNER CAN RESUME IMMEDIATELY**

## 1. Current behavior and risk

The Vault currently exposes `emergencyPause()` and `resumeAfterReview()`, both controlled by the same owner. The pause blocks Vault requests and executions, but it does not pause the game, player claims, jackpot, company withdrawals, or backend signers. The name `resumeAfterReview` does not enforce a review.

Do not treat the current Vault pause as a system-wide emergency stop or the current resume function as independent incident recovery.

## 2. Required future behavior

A future implementation should separate three powers:
- **Pause authority:** may stop affected operations immediately; must not be able to resume.
- **Recovery proposer:** submits a structured recovery proposal after incident containment and reconciliation.
- **Recovery approver:** independent governance threshold approves the proposal; must not be the same single key that initiated it.

The production owner/approver should be the selected audited multisig governance contract, not a browser wallet EOA.

## 3. On-chain recovery proposal

Each recovery proposal should bind:
- monotonically increasing proposal ID;
- affected pause domain(s);
- incident ID (`bytes32`);
- hash of the off-chain incident report and evidence bundle;
- hash/version of the reconciliation report;
- exact contract addresses and code/version references reviewed;
- proposer and approval threshold evidence;
- creation time and earliest execution time;
- status: proposed, approved, executed, cancelled, expired.

No private player data or secrets belong on-chain; publish only hashes and non-sensitive references.

## 4. Timing and execution

Recommended baseline:
- Pause: immediate.
- Recovery proposal: only after all required checks are complete.
- Recovery delay: 24 hours after the required governance threshold approves the exact proposal.
- Execution: permissionless after the delay, but only for the exact approved proposal and unchanged incident/evidence/reconciliation hashes.
- Cancellation: governance may cancel before execution; cancellation is permanent for that proposal.
- Any material change requires a new proposal and a new delay.

A 24-hour delay is a proposed safety default, not an already approved founder setting. A delay never substitutes for solvency, signer rotation, security fixes, independent review or reconciliation.

## 5. Mandatory recovery checklist

Before approving resume:
1. identify affected domains and incident start/end;
2. revoke/rotate compromised keys and verify signer inventory;
3. verify chain ID, contract addresses, runtime code hashes, owners and roles;
4. reconcile Vault and every segment balance against append-only ledger events;
5. reconcile every open round, max exposure, unpaid player liability, claim reservation, submitted payout, jackpot earmark/award and company obligation;
6. confirm Player Protection liabilities remain fully covered plus approved buffer;
7. confirm Game exposure and pending settlements remain reserved;
8. confirm jackpot campaign earmarks and approved unpaid awards remain funded;
9. confirm pending withdrawals and reallocation reservations are not double-counted;
10. run incident-specific regression and invariant tests;
11. obtain the required independent reviewer/governance approvals;
12. publish the non-sensitive recovery report and bind its hash to the proposal.

If any check fails or is incomplete, the affected domain remains paused.

## 6. Scope and invariants

- Resuming Vault releases must not resume game wagers, claims, jackpot or company withdrawals automatically.
- Each pause domain has an independent state and resume decision.
- Resume never changes historical game results, claims, paytables, campaign rules or liabilities.
- No pause or recovery action can move AUC between segments.
- No owner sweep, generic release or emergency bypass is introduced.
- Existing pending Vault requests must be explicitly reviewed; do not silently execute them on resume.
- Already-finalized player liabilities remain liabilities during an incident.

## 7. Required tests

- Pauser cannot resume.
- Recovery proposer alone cannot approve or execute.
- Approval below threshold fails.
- Wrong incident/evidence/reconciliation hash fails.
- Execution before delay fails at the exact boundary.
- Cancelled, expired or executed proposals cannot be replayed.
- A changed report requires a new proposal and timelock.
- Resume of one domain does not resume another.
- Pending requests and all financial reservations remain invariant through pause/proposal/cancel/execute.
- Unauthorized EOA and stale former multisig cannot resume.
- Reorg, duplicate event, signer rotation and interrupted recovery scenarios are tested.

## 8. Implementation gate

Do not implement a custom multisig or recovery authority until the treasury governance model is selected. Prefer integrating a well-established, independently audited multisig for owner authority, with narrowly scoped pause roles and a separately enforced recovery delay. Review exact dependency version, deployment bytecode, chain compatibility and ownership handover before any deployment.

This specification does not change the current Solidity contract.
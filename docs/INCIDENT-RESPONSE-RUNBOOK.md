# AUREON incident response runbook — Sepolia foundation

Status: engineering draft only. This is not an audited operational procedure and must be reviewed before any live-value use.

## Purpose

Stop new exposure during an incident without silently deleting, reallocating, or confiscating an existing player's balance, stake principal, funded claim, or settlement right.

## Pause controls and their exact scope

| Control | Blocks | Continues |
|---|---|---|
| Round Controller `emergencyPause()` | Opening new rounds | Stake confirmation for an already-open round; VRF request/fulfillment; finalization |
| Treasury Vault `emergencyPause()` | New stake ingress; segment transfer requests/execution; funding a new Player Protection settlement | Existing Player Protection claims remain independently claimable |
| Both paused | New rounds and new stake ingress; new Vault-funded settlements and Vault releases | VRF fulfillment/finalization already permitted by Controller/consumer; claims already funded in Player Protection |

The Controller and Vault are separate controls. There is no single atomic global pause transaction. The operator must verify both states independently.

## Initial containment checklist

1. Stop external game traffic and disable the frontend's new-play entry point. Frontend disabling is supplementary; on-chain controls remain authoritative.
2. Call Controller `emergencyPause()` from its owner account.
3. If stake ingress or Vault releases must also stop, call Vault `emergencyPause()`.
4. Read back `paused()` on both contracts and record transaction hashes, block numbers and UTC timestamps.
5. Verify that a new `openRound` reverts with `SystemPaused`; if Vault pause is active, verify a new stake deposit reverts.
6. Do not revoke the configured VRF consumer or disable its coordinator merely to stop new play: doing so may strand already-staked rounds.
7. Do not sweep Game Treasury principal, Player Protection liabilities, or any segment balance as an incident shortcut.

## Existing rounds and player claims

- Keep the VRF fulfillment and finalization path available for already-staked rounds, unless there is evidence the randomness source itself is compromised.
- A finalized positive payable may remain unfunded while the Vault is paused. Preserve the Controller obligation and retry only after incident review and backing checks.
- A Player Protection claim that was already funded remains claimable by its frozen wallet. Do not pause or alter that claim to contain a new-round incident.
- A zero-payable result does not authorize principal confiscation, refund, or company allocation. Principal disposition remains governed by the separate policy gate.
- If randomness is missing, contradictory, or suspected compromised, preserve all round records and do not invent a result or refund. The current foundation has no complete post-stake void/refund transition; escalate for reviewed recovery design.

## Evidence to preserve

- Chain ID, contract addresses, deployed bytecode hashes and source/build metadata.
- Incident start/end times in UTC, block numbers and transaction hashes.
- Round IDs, frozen player wallet/reference, stake, adapter/version, rules/config hashes, VRF request IDs and callback/finalization events.
- Game Treasury token balance, held/allocated/refundable principal counters, free liquidity, Controller open exposure and payout obligations.
- Player Protection token balance, total funded, total claimed and unpaid liability.
- Vault segment budgets, released/pending amounts, pause state and pending transfer requests.

Never collect seed phrases, private keys, passwords, or wallet recovery material as incident evidence.

## Recovery checklist

1. Identify and document root cause; reconcile every affected round and token balance.
2. Confirm protected principal and Player Protection liabilities remain fully backed.
3. Confirm adapter identity, VRF request-to-round mapping, coordinator configuration and all relevant roles.
4. Resolve every already-staked round using its frozen terms; do not open new rounds as a test.
5. Obtain independent review for any ambiguous, missing-randomness, reorg, or disputed round.
6. Resume the Vault only when new ingress/releases/settlement funding are safe; resume the Controller only after the game path is safe.
7. Verify read-back pause states, then run a controlled zero-value test before restoring frontend traffic.

## Non-goals and release gate

This runbook does not create a refund entitlement, authorize a Treasury transfer, replace a security audit, or authorize a live-chain transaction. It must be reviewed and rehearsed on a test network before production use. Owner-key compromise, VRF coordinator compromise, and a stuck post-stake round require separate reviewed response plans.

# AUREON Player Liability State Machine

Status: **IMPLEMENTATION SPECIFICATION — DESIGN ONLY; DOES NOT ENABLE AUC CLAIMS**

This document defines the accounting lifecycle that must exist before a Player Protection claim signer or payout function is enabled. It complements `AUC_PLAYER_CLAIM_AUTHORIZATION.md`; it does not select or create a signing key.

## 1. Canonical liability record

Every real-AUC player liability must have one immutable identity and an auditable history. The canonical record must bind:

- globally unique `liabilityId` and, where applicable, `claimId`;
- player account ID (opaque, non-secret) and the wallet verified for that liability;
- chain ID, AUC token contract, decimals and exact integer amount in base units;
- source type and source reference: finalized game round, verified deposit, approved correction, or other explicitly permitted source;
- game/paytable/accounting policy version where applicable;
- creation, finalization, reservation and expiry timestamps;
- status, version number and append-only transition history.

Never use floating-point token amounts. Never infer a liability from a browser balance, local storage, a screenshot, an admin note, or a DEMO_AUC row.

## 2. State machine

Allowed forward transitions:

1. `PROVISIONAL` — a source event exists but is not yet eligible for withdrawal. It is not included in withdrawable balance.
2. `FINALIZED` — the source event and accounting calculation are final under the applicable versioned rules. The amount and wallet are frozen.
3. `RESERVED` — the accounting transaction atomically reserves this exact amount against the player's available liability and the funded Player Protection capacity. A unique reservation ID is recorded.
4. `AUTHORIZED` — the required independent authorization has been issued for the exact chain, reserve, token, wallet, amount, claim ID, nonce and expiry. Authorization alone is not proof of payment.
5. `SUBMITTED` — a transaction hash has been recorded, but payment is not yet final. The claim remains reserved and cannot be issued again.
6. `PAID` — the configured chain finality policy has been met and an independent receipt check confirms the expected token, reserve, amount, recipient, claim ID and successful transaction status.

Terminal non-payment states:

- `CANCELLED` — cancelled before submission; reservation is released atomically.
- `EXPIRED` — authorization expired before a transaction was submitted; reservation may be released only after checking that no valid claim transaction is pending or confirmed.
- `REVOKED` — authorization was revoked before submission; reservation release requires the same chain-state check.
- `DISPUTED` — frozen for investigation; no new authorization or reservation release is permitted until an auditable resolution.

A submitted transaction that reverts may return to `RESERVED` only after the backend verifies the failed receipt and confirms the claim was not consumed. A replaced or dropped transaction must be reconciled against chain state before any retry. A timeout is never proof of failure.

## 3. Atomic accounting invariants

The backend database must enforce these invariants in serializable transactions or equivalent row-locked operations:

- A finalized source event creates at most one liability.
- A liability can have at most one live reservation and one active claim ID.
- A player's withdrawable amount decreases when the reservation is created, not when the browser submits the transaction.
- Total live reservations plus paid-but-not-yet-reconciled obligations must never exceed the funded Player Protection capacity available under the approved buffer policy.
- The same claim ID, nonce, round ID or source event cannot create a second payment.
- Wallet changes after finalization do not rewrite the destination of an existing liability.
- A failed authorization or transaction does not silently erase the liability.
- Releasing a reservation restores exactly the same amount once; duplicate cancellation/release attempts are idempotent.
- Database status is not payment evidence. Only a verified on-chain receipt can move a submitted claim to `PAID`.

## 4. Concurrency and idempotency

All user withdrawal requests must carry a client-generated idempotency key, but the server must generate and enforce the canonical reservation and claim IDs. Repeated requests with the same idempotency key return the existing request. A different key cannot reserve an amount already reserved by another live request.

Concurrent withdrawals for one player must lock or atomically compare-and-swap the player's liability balance. Concurrent claims across different players must share a reserve-wide capacity check. The contract remains the final enforcement layer for one-time claim IDs and funded token balance.

## 5. Reconciliation worker

A server-side reconciliation process must continuously compare:

- finalized liabilities in the accounting ledger;
- live reservations and authorizations;
- submitted transactions and their canonical chain receipts;
- on-chain claim IDs/nonces already consumed;
- Player Protection token balance and any explicitly approved buffer;
- backend withdrawal statuses.

It must alert and pause new AUC withdrawals on unexplained differences, chain reorganization, duplicate identifiers, unexpected token movement, signer anomalies or reserve insolvency. It must never auto-correct by inventing a liability, changing a recipient, or moving funds from another segment.

## 6. Required test matrix

Before real claim code is accepted, tests must cover:

- two simultaneous withdrawals against the same player balance;
- two players reserving against the last available reserve capacity;
- duplicate source event, idempotency key, liability ID, claim ID and nonce;
- wallet relink after finalization;
- expiry/revocation while a transaction is pending;
- successful receipt, reverted receipt, replaced transaction, dropped transaction and reorganization;
- backend restart between reservation, authorization, submission and receipt reconciliation;
- token transfer failure and reserve underfunding;
- duplicate worker execution and out-of-order event delivery;
- invariant/fuzz checks that no liability is paid twice and no released reservation is counted twice.

## 7. Explicit non-goals

This specification does not define the 7%/7% economics, withdrawal fee, player reserve buffer percentage, signer custody model, randomness provider, legal eligibility, or mainnet policy. It does not convert existing DEMO_AUC balances or withdrawal records into AUC liabilities. Those are separate gates and must not be inferred by code.

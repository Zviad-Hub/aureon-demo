# AUREON Automatic Player Withdrawal — Implementation Plan

Status: **POLICY CONFIRMED — BASIC DIRECT PLAYER CLAIM IMPLEMENTED; AUTOMATED PRODUCTION WITHDRAWAL INTEGRATION REMAINS INCOMPLETE**

## 1. Binding product rule

An ordinary player withdrawal of finalized, funded, withdrawable AUC must not require:
- the founder's OKX signature or personal approval;
- a founder-controlled transaction;
- routine admin approval or a manual queue decision.

The founder remains the sole owner of owner-controlled AUREON contracts. Player withdrawal authorization is a separate, narrowly scoped service and does not make that service a Treasury owner, token owner, deployer or general fund controller.

The player's initial on-chain claim may require the player's own wallet signature and native gas. This is not founder approval. A later gas-sponsored claim may be introduced without changing the no-founder-approval rule.

## 2. Non-negotiable separation of authority

| Authority | Permitted | Forbidden |
|---|---|---|
| Founder OKX owner | Treasury configuration, approved funding/reallocation, pause and recovery owner actions | Routine approval of each player withdrawal; arbitrary access to Player Protection liabilities |
| Automatic claim signer | Authorize one exact, already-funded and finalized player liability | Move funds, choose a different recipient, alter amount, create liabilities, administer Treasury or mint AUC |
| Player wallet | Initiate its own claim and receive the exact payout | Claim for another wallet or exceed its finalized liability |
| Admin monitoring UI | Read status, show alerts and reconcile exceptions | Become a manual approval dependency for ordinary withdrawals |

There is one founder owner wallet, not a multisig. The isolated claim-authorization key is not an additional owner wallet or co-signer; it is a restricted service credential. Its compromise remains a material risk and must be constrained by contract-level limits, revocation and monitoring.

## 3. Required funding path — critical dependency

The current token blocks direct AUC transfers to all four segment contracts unless the Treasury Vault is the sender. The current Vault only releases AUC to fixed segment contracts under its one-time segment budgets and timelocks. The Player Protection contract is currently a locked-balance shell.

Therefore, do not write a claim function in isolation and assume it can safely receive or account for game winnings. A dedicated, reviewed funding path is required first.

Future settlement funding must:
1. Start from an authoritative, finalized game-round settlement.
2. Verify the Game Treasury's available balance after accepted-round exposure, pending settlements and operating buffer.
3. Return the exact payable amount from Game Treasury to the Vault through an explicitly permitted segment-to-Vault interface.
4. Have the Vault forward the exact amount to Player Protection through a dedicated, narrowly scoped funding operation.
5. Atomically record the same amount as the player's finalized liability in Player Protection, keyed by a unique settlement/liability ID.
6. Revert every leg if any transfer, accounting update, validation or replay check fails.

This dedicated settlement path must not reuse the one-time initial segment budget as a rolling payout mechanism, must not create a general segment sweep, and must not let the owner or backend choose arbitrary recipients. The existing Vault API does not implement this path. Until it exists and passes tests, no real AUC player liability can be created.

Deposit-backed liabilities need their own verified deposit/finality and funding route; they must not be mixed with game-winnings settlement records.

## 4. Canonical reserve accounting

Use integer AUC base units only.

- `playerLiability[player]`: finalized, unpaid amount owed to the player.
- `totalOutstandingLiability`: sum of all players' finalized unpaid liabilities, including claims reserved or in-flight.
- `claim reservation`: locks a portion of an existing liability to prevent concurrent or duplicate claims; it is not a second liability.
- `reserveBalance`: actual AUC balance of Player Protection.
- `buffer`: approved, versioned minimum reserve buffer.

Required solvency invariant:

```
reserveBalance >= totalOutstandingLiability + buffer
```

For reallocation only, eligible surplus is:

```
max(0, reserveBalance - totalOutstandingLiability - buffer - pendingOutgoingReservation)
```

Ordinary player payout reduces the actual reserve balance and the player's and aggregate liability by the same exact amount in the same transaction. A reservation does not reduce liability. A paid claim must never be counted twice or remain as an unpaid liability after successful transfer.

## 5. Automatic claim lifecycle

`FINALIZED -> RESERVED -> AUTHORIZED -> SUBMITTED -> PAID`

Alternative safe outcomes:
- `CANCELLED / EXPIRED / REVOKED`: only when chain state proves no live or successful transaction can consume the authorization; liability remains unpaid.
- `DISPUTED`: freeze the claim and reservation until auditable reconciliation; never silently erase the liability.

The authorization must bind:
- chain ID;
- Player Protection contract and AUC token;
- claimant and recipient (same verified wallet);
- exact amount in base units;
- unique liability ID, claim ID and player nonce;
- issue and expiry times;
- authorization policy version.

The contract must verify the caller is the bound player wallet, claim ID/nonce is unused, authorization is valid and unrevoked, amount is within the player's available liability, and reserve solvency remains valid. State updates precede the external token transfer; a failed transfer reverts all state changes. The backend marks PAID only after canonical receipt and configured finality checks.

## 6. Failure handling and availability

- If the reserve is underfunded, stale or inconsistent, block new liabilities and new wagers that could create further exposure.
- Do not erase or haircut already finalized player liabilities.
- If the claim signer or payout service is unavailable, keep the liability payable and the request visibly unpaid; restore service and reconcile before retrying.
- A timeout, dropped transaction or frontend error is not proof that payment failed.
- Reconcile the chain before releasing reservations or issuing a replacement authorization.
- Use idempotency keys for every source settlement, liability, claim and payout job.
- A reorg or duplicate event must not create or pay a liability twice.

## 7. Required implementation sequence

1. Freeze and review the game settlement event schema and authoritative source.
2. Specify and implement the dedicated Game Treasury -> Vault -> Player Protection atomic funding interface.
3. Implement the Player Protection liability ledger and invariant checks.
4. Implement the restricted automatic claim signer, secret isolation, expiry, revocation and rotation.
5. Implement the claim contract with caller/recipient binding and one-time claim IDs/nonces.
6. Implement backend receipt reconciliation, idempotent retries and operational alerts.
7. Add player UI that clearly distinguishes available, reserved, submitted, paid, failed and disputed amounts.
8. Add admin read-only monitoring; do not add an approval button for ordinary player withdrawals.
9. Run unit, integration, concurrency, fuzz and invariant tests, including failure injection and reorg simulations.
10. Obtain independent smart-contract and backend security review before any Sepolia claim test with mock funds.

## 8. Minimum acceptance tests

- A finalized, funded player liability can be withdrawn without founder or admin approval.
- No founder OKX signature is requested anywhere in the ordinary player withdrawal path.
- Only the player wallet bound to the liability can claim and receive it.
- Amount cannot exceed that player's finalized, unpaid and unreserved liability.
- Two concurrent claims cannot spend the same liability or reserve funds twice.
- Duplicate settlement IDs, liability IDs, claim IDs and nonces cannot be replayed.
- Failed transfer reverts claim consumption and liability reduction.
- Expired, revoked, wrong-chain, wrong-token, wrong-contract, wrong-caller or wrong-recipient authorization fails.
- A signer compromise cannot redirect funds, change a signed amount, create an unfunded liability or access Treasury funds.
- Reserve underfunding blocks new liabilities and new risky wagers without deleting old liabilities.
- Pending claims remain included in total outstanding liabilities exactly once.
- Backend timeouts, dropped/replaced transactions and chain reorgs cannot cause duplicate payment.
- Game Treasury funding, Vault forwarding and liability creation are atomic; any failed leg reverts all legs.

## 9. Current readiness

Not implemented:
- no AUC game settlement or wager acceptance;
- a partial Game Treasury -> Vault -> Player Protection funding route and one-time Player Protection claim now exist in the contract branch;
- no production game/deposit source integration or complete per-player liability/buffer accounting;
- no automatic claim signer, relayer, gas sponsorship or production payout service;
- no deployed or audited real-AUC player withdrawal service; the existing contract claim is not production authorization.

The existing DEMO_AUC withdrawal path is separate and must never be treated as proof of real AUC payment capability. No contract is deployed to Sepolia or Mainnet. This plan does not authorize deployment or real-value use.

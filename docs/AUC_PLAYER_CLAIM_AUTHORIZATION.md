# AUREON Player Protection — On-chain Claim Authorization Plan

Status: **DESIGN ONLY — NO CLAIM FUNCTION, SIGNER OR PAYOUT IS ENABLED**

## Why this is a separate gate

The Player Protection Reserve must pay only a player's confirmed, withdrawable AUC liability to that player's own verified wallet. A browser balance, local storage value, client-supplied amount, admin note or ordinary database row is not sufficient proof of an on-chain debt.

The current game/backend branch is a demo-credit system. Its existing withdrawal and payout-queue migrations explicitly keep payout execution disabled, label queued jobs as DEMO_AUC by default, and do not provide a real AUC claim-signing service. Game-winnings withdrawals were also explicitly disabled in an earlier eligibility hardening migration pending trustworthy server-side game outcomes. Therefore, those existing demo records must not be treated as real AUC liabilities or used as claim authority.

## Required end-to-end flow

1. **Settle the game server-side.** A trusted game settlement service records the final round result and ledger entries atomically. The browser cannot author a win, loss, deposit or withdrawal entitlement.
2. **Calculate a withdrawable liability.** A dedicated accounting process reconciles finalized deposits, stakes, wins, fees, reversals, previous withdrawals and outstanding requests. It emits an immutable claim record with a unique claim ID.
3. **Verify the destination.** The claim record must reference the wallet currently linked to the authenticated player through the existing wallet-ownership proof. A changed wallet requires fresh proof and must not silently redirect an already-issued claim.
4. **Reserve funds before signing.** The liability is reserved exactly once in the accounting ledger. The total reserved claims must not exceed the funded Player Protection Reserve balance after any formally approved buffer.
5. **Issue a typed authorization.** A dedicated server-side signing service signs a structured message binding at least: chain ID, reserve contract address, token address, player wallet, exact token amount in base units, unique claim ID, per-player nonce, issue time and expiry.
6. **Player submits the claim.** The player's wallet calls the reserve contract. The player's wallet must be both the caller and the recipient in the signed authorization.
7. **Enforce one-time payment.** The contract marks the claim ID used and updates liability/claimable accounting before the external token call. If the token transfer fails, the entire transaction reverts, so the claim is not consumed. A repeated claim ID cannot pay twice.
8. **Reconcile the receipt.** The backend verifies the chain, contract, event, amount, recipient and transaction status before marking its off-chain withdrawal record paid. A database status alone never proves payment.

## Security properties

- No owner sweep, arbitrary recipient, rescue transfer or general-purpose withdrawal from Player Protection.
- No admin ability to select a different recipient or alter the signed amount.
- The signature is chain- and contract-specific to prevent cross-chain or cross-contract replay.
- The claim ID is globally unique; the per-player nonce is monotonic or otherwise strictly one-time.
- Expired, revoked, duplicate, underfunded or malformed claims fail closed.
- The contract must enforce that reserve token balance is at least total outstanding liabilities before authorizing new liabilities or paying a claim.
- A claim is payable only to the verified wallet embedded in the authorization, never a user-supplied alternate address.
- The backend signing key is separate from Supabase service-role credentials, user wallet keys, treasury owner keys and deployment keys.
- Signing keys are held in a managed secret/HSM/KMS environment; never in browser code, GitHub source, SQL tables, or client-visible Edge Function responses.
- Signer rotation and emergency revocation need a deliberate owner-controlled process and an audited recovery plan. A signer compromise must not permit arbitrary recipient redirection.

## Important threat-model decision still required

A single backend signer is a high-value authority: if compromised, it may authorize false liabilities up to whatever on-chain and reserve-balance limits exist. The contract can prevent redirection, replay and overpayment relative to its accounting, but it cannot independently prove that a game outcome or database liability is economically genuine.

Before enabling a signer, decide whether claim issuance needs:
- one isolated signer plus strict per-claim and daily limits, monitoring, and rapid revocation; or
- two independent approvals (for example, a backend settlement signer plus a separately controlled risk/owner approval), with the operational cost that this may delay player withdrawals.

Do not silently choose a signer architecture or add a private key just to make a demo claim work. This is a material custody and player-funds security decision.

## Required tests before implementation is accepted

- Valid claim pays the exact amount only to the signing player's wallet.
- Wrong caller, wrong recipient, wrong token, wrong chain and wrong reserve address all revert.
- Duplicate claim ID and duplicate nonce revert.
- Expired or revoked authorization reverts.
- A player cannot claim more than the reserved liability.
- New liabilities cannot exceed funded reserve balance minus protected buffer.
- Failed ERC-20 transfer reverts all claim state changes.
- Two concurrent claims cannot spend the same liability.
- A compromised signer cannot change a signed recipient or amount.
- Owner cannot sweep, redirect or reclassify protected funds.
- Fuzz/invariant tests maintain the solvency bound and prevent double payment.

## Current boundary

The existing Player Protection contract remains a locked-balance shell with no outbound transfer method. Do not add a payout function until the backend's real-AUC liability source, signer custody model, key-revocation process, accounting reconciliation and tests are agreed and implemented. Sepolia tests with mock liabilities are not evidence that real player funds are safe.

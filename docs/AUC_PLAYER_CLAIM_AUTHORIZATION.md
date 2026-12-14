# AUREON Player Protection — Automatic Player Withdrawal Authorization

Status: **DESIGN ONLY — AUTOMATIC PLAYER PAYOUT POLICY RECORDED; NO CLAIM FUNCTION, SIGNER OR PAYOUT IS ENABLED**

## 1. Confirmed operating policy

A player's finalized, withdrawable AUC balance must be payable without the founder's personal approval, OKX signature, admin approval or manual review for each ordinary withdrawal.

The founder remains the sole owner of owner-controlled AUREON contracts. That ownership does not make the founder an approver or intermediary for routine player withdrawals. The player's ordinary withdrawal must never request a signature from the founder's wallet.

The player may need to initiate and sign their own wallet transaction and pay network gas under the initial claim design below. This is the player's transaction, not the founder's. A later gas-sponsored/meta-transaction design may remove the player's gas requirement, but must not introduce founder approval.

## 2. Trusted source of a payable amount

The current game/backend branch is a demo-credit system. Its existing withdrawal and payout-queue migrations explicitly keep payout execution disabled, label queued jobs as DEMO_AUC by default, and do not provide a real AUC claim-signing service. Existing demo records must never be treated as real AUC liabilities or claim authority.

Before an AUC withdrawal can be offered:
1. Settle the game server-side. The browser cannot author a win, loss, deposit or withdrawal entitlement.
2. Reconcile finalized deposits, stakes, wins, fees, reversals, previous withdrawals and outstanding requests under a versioned policy.
3. Create an immutable, uniquely identified payable liability only when the exact amount is funded in Player Protection.
4. Bind the liability to the player's verified wallet. A later wallet relink must not silently redirect an existing liability.
5. Reserve the exact amount once, preventing concurrent or duplicate withdrawals from spending it twice.

## 3. Automatic claim and payout flow

1. Player requests withdrawal from their own account.
2. Backend independently verifies authentication, finalized withdrawable liability, bound wallet, limits, sanctions/fraud controls where legally required, and reserve solvency.
3. The system reserves the exact claim amount and issues a narrowly scoped typed authorization automatically. No founder or routine admin approval is part of this flow.
4. The player submits the claim from the same verified wallet that receives the AUC. The wallet is both caller and recipient in the authorization.
5. The contract checks chain, token, reserve, claimant, recipient, amount, unique claim ID, nonce, expiry, revocation status and liability coverage; it pays exactly once.
6. The backend reconciles the canonical transaction receipt and configured finality before marking the withdrawal paid.
7. Failed, reverted or uncertain transactions remain unpaid. The system reconciles chain state before safely releasing or retrying a reservation; timeout alone is not proof of failure.

The initial player-submitted transaction may require the player's own wallet confirmation and native gas. This is not founder approval. If gas sponsorship is later introduced, the relayer may submit only the exact player-authorized claim and may not redirect or change it.

## 4. Authorization signer boundary

A dedicated, isolated backend claim-authorization signer may issue automatic authorizations only for already-finalized and funded player liabilities. It is not the founder's OKX wallet and must not have Treasury ownership, deployment, minting or arbitrary-transfer authority.

The signer must:
- sign a typed message binding chain ID, reserve contract, token, claimant, recipient, exact base-unit amount, unique claim ID, nonce, issue time and expiry;
- enforce per-claim and aggregate outstanding-liability limits on-chain;
- use a managed secret/HSM/KMS environment, separate from Supabase service-role credentials and all wallet owner keys;
- support immediate revocation/rotation and alerting;
- fail closed on stale accounting, reserve underfunding, reconciliation mismatch or suspicious activity;
- never accept browser-supplied balances, amounts or destinations as authority.

Independent security monitoring and technical review are advisory controls; they do not add another signer or an approval step to ordinary player withdrawals. A compromised signer remains a material risk and must be constrained by on-chain liability accounting, reserve funding, per-claim limits, replay protection and revocation.

## 5. Security properties

- No founder approval, founder wallet signature, owner sweep, arbitrary recipient, rescue transfer or general-purpose withdrawal from Player Protection.
- No admin ability to select a different recipient or alter the signed amount.
- The signature is chain- and contract-specific to prevent cross-chain or cross-contract replay.
- The claim ID is globally unique; the per-player nonce is strictly one-time.
- Expired, revoked, duplicate, underfunded or malformed claims fail closed.
- The contract enforces reserve balance >= total outstanding liabilities + approved buffer before new liabilities or payments.
- A claim is payable only to the verified wallet embedded in the authorization.
- The backend signer cannot move Treasury funds or authorize a payout beyond the player's recorded liability.
- A failed token transfer reverts claim consumption and liability reduction.

## 6. Required tests before implementation is accepted

- Valid player claim pays the exact amount only to the player's verified wallet.
- No founder signature, owner approval or routine admin approval is requested or required.
- Wrong caller, recipient, token, chain or reserve reverts.
- Duplicate claim ID/nonce, expired/revoked authorization and over-limit claim revert.
- A player cannot claim more than finalized, funded and unreserved liability.
- Failed ERC-20 transfer reverts all claim state changes.
- Concurrent claims cannot spend the same liability or reserve funds twice.
- Wallet relinking cannot redirect an existing finalized liability.
- Underfunding or stale reconciliation blocks new liability creation and unsafe new wagers; existing recorded liabilities are preserved.
- A compromised signer cannot change a signed recipient or amount or access Treasury funds.
- Fuzz/invariant tests maintain solvency and prevent double payment.

## 7. Current boundary

The existing Player Protection contract remains a locked-balance shell with no outbound transfer method. No liability ledger, claim authorization signer, payout, gas relayer or automatic AUC withdrawal is implemented. Existing Supabase balances and withdrawals remain DEMO_AUC and are not real AUC liabilities. No AUC game wager, settlement or player withdrawal is enabled. No contract has been deployed to Sepolia or Mainnet.

Implementation requires a canonical funded-liability ledger, bounded automatic signer, claim contract, reconciliation process, failure/retry handling and unit/integration/invariant/fuzz tests, followed by independent security review. The policy decision that ordinary withdrawals require no founder approval is already fixed; the technical controls must implement it safely.

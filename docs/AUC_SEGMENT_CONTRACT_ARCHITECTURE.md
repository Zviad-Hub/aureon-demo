# AUREON Segment Contracts — Architecture and Implementation Gates

Status: **SOURCE-ONLY FOUNDATION — COMPILED AND UNIT-TESTED; NOT DEPLOYED OR AUDITED**

## Purpose

The AUREON reserve is divided into four independent AUC segment contracts. Each contract has its own token balance, role, accounting and narrowly scoped outflow rules. The Network/Gas Reserve is separate native ETH accounting; it is not an AUC token segment.

## Segment boundaries

### 1. Game Treasury
- Receives only explicit Vault releases and authorized operational funding.
- Future game-round settlement must use a deterministic, server-authorized settlement protocol.
- Must check both available liquidity and maximum potential round exposure before accepting a wager.
- Cannot spend Player Protection, Jackpot or Company balances.
- If liquidity or settlement integrity checks fail, new wagers stop.

### 2. Player Protection Reserve
- Must track confirmed withdrawable player liabilities separately from token balance.
- Available surplus = token balance minus all confirmed liabilities and any formally approved buffer.
- Player claims must be paid only to the verified claimant address, with replay protection and an idempotent claim identifier.
- No owner withdrawal, company transfer, jackpot funding or general-purpose sweep.
- A claim must not be marked paid until the token transfer succeeds.
- Underfunding must trigger a new-wager pause signal; it must never be repaired by silently borrowing from another segment.
- **Current implementation is only a locked-balance shell. Claim accounting and payout are intentionally not enabled.**

### 3. Jackpot Treasury
- Accepts only explicit prefunding.
- Future implementation must maintain separate per-jackpot earmarks and caps.
- Pays only a qualifying, independently verifiable game result after eligibility checks and required administrative verification.
- Administrative review can verify evidence and approve a claim; it cannot choose a winner, alter randomness or redirect an award.
- No use for game liquidity, company costs or player withdrawals.
- **Current implementation is only a locked-balance shell.**

For Jackpot Treasury's per-campaign earmark buckets, unpaid-award accounting, no-double-counting convention and future reallocation eligibility equation, see [Jackpot Campaign Accounting and Reallocation Gate](./AUC_JACKPOT_CAMPAIGN_ACCOUNTING_AND_REALLOCATION.md). The current Jackpot shell has no campaign ledger, payout function or outbound method and must report zero eligible surplus.

### 4. Company Treasury
- Receives only the finalized company allocation under the approved accounting formula.
- No direct access to Player Protection or Jackpot balances.
- Any company withdrawal policy must be separate, logged and timelocked where appropriate.
- **Current implementation is only a locked-balance shell.**

For the Game Treasury's detailed exposure buckets, free-liquidity equation, round-to-player-liability handoff and reallocation acceptance tests, see [Game Treasury Exposure Accounting](./AUC_GAME_TREASURY_EXPOSURE_ACCOUNTING.md). The current shell has no such ledger and must report zero eligible surplus.

For the Player Protection Reserve's canonical liability ledger, solvency equation, atomic funding/claim lifecycle and reallocation acceptance tests, see [Player Protection Liability Accounting](./AUC_PLAYER_PROTECTION_LIABILITY_ACCOUNTING.md). The current shell has no liability ledger, buffer policy or outbound method and must report zero eligible surplus.

For Company Treasury's finalized inflow records, expense and withdrawal reservation buckets, 24-hour accounting-cycle requirements and reallocation eligibility formula, see [Company Treasury Accounting and Withdrawal Gates](./AUC_COMPANY_TREASURY_ACCOUNTING_AND_WITHDRAWAL_GATES.md). The current Company shell has no ledger or outbound method and must report zero eligible surplus.

For the shared global accounting model—including cross-segment conservation, common event schema, segment eligibility formulas, no-double-counting rules, reconciliation and emergency controls—see [Cross-Segment Financial Accounting Model](./AUC_CROSS_SEGMENT_FINANCIAL_ACCOUNTING_MODEL.md). It consolidates the four segment specifications but does not change current contract behavior; all segment eligible surplus remains zero until the relevant ledgers are implemented and independently reviewed.

## Current source behavior

- `AureonToken.sol` mints the fixed 100,000,000 AUC supply once: 100,000 AUC to the founder's personal wallet and 99,900,000 AUC to the Vault. There is no public mint function.
- `AureonTreasuryVault.sol` currently routes funds only from the Vault to four fixed segment contract addresses, applies a 48-hour normal delay, a 10-minute emergency delay limited to Game Treasury and 1,000,000 AUC, and requires a one-time hard budget for each segment. A separate founder-approved cross-segment reallocation path is documented but not implemented; see [policy](./AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md). Pending and executed releases consume only that segment's allocation; no segment can borrow another segment's unused budget.
- Each segment inherits `AureonSegmentBase.sol`, supports one-time token and Vault wiring, and deliberately has no outbound transfer function. The AUREON token now freezes the four segment addresses from the Vault at construction and rejects AUC transfers to those addresses unless the Vault itself is the sender. This closes the direct-AUC-transfer path that would otherwise bypass Vault delays and budgets. Other ERC-20 tokens or native ETH can still be sent accidentally to a segment and may become permanently stranded because the segment has no recovery or outbound function. Fund AUC segments only through the Vault's approved, delayed release process.
- The Vault's one-time token configuration verifies the token's immutable `treasuryVault()` binding points back to that exact Vault; a different or non-AUREON token contract is rejected. The token itself reads and freezes the four segment destinations from the Vault and permits AUC transfers into them only when the Vault is the sender.
- Each segment now declares its fixed Vault slot (Game, Player Protection, Jackpot or Company). `configureVault` checks the Vault's `segmentRecipient` mapping and rejects a Vault that does not register that exact segment contract in the correct slot; this prevents accidental cross-wiring during deployment.
- The segment contracts are **not payout-ready**. No player claims, game settlements, jackpot payouts or company withdrawals are enabled.

## Deployment ordering and address wiring

The Vault constructor requires all four recipient addresses to already contain contract code. To avoid circular dependencies:
1. Deploy the four segment contracts with the founder OKX address as owner. They initially have no token or Vault configured.
2. Deploy the Vault with the four segment contract addresses.
3. Call each segment's one-time `configureVault(vaultAddress)` from the founder wallet.
4. Deploy AUREON Token with the founder wallet and Vault address; the fixed supply is minted once.
5. Call the Vault's one-time `configureToken(tokenAddress)`.
6. Call each segment's one-time `configureToken(tokenAddress)`.
7. Verify chain IDs, all owner addresses, segment-to-Vault references, Vault recipient references, exact Vault/segment token identity and token balances.
8. Agree the exact four segment budgets, then call `configureSegmentBudgets([game, playerProtection, jackpot, company])` once. The total cannot exceed the Vault balance; any unallocated remainder stays locked. Budgets cannot be edited after configuration. The 60,000,000 / 20,000,000 / 10,000,000 / 9,900,000 AUC figures used in automated test fixtures are examples only, not an approved live allocation; do not copy them into deployment settings.

The token and Vault configuration order above is intentional: the Vault address is known before token deployment, while the token address is only known after deployment. No private key or signing secret is embedded in the contracts. The AUREON token rejects direct transfers to registered segments unless the Vault is the sender. Do not send other ERC-20 tokens or native ETH directly to segment contracts; they have no recovery function.

## Vault pending-request accounting

A pending request is a commitment against the Vault balance. The Vault:
- Tracks the aggregate amount reserved by all live requests.
- Rejects a new request if free balance (balance minus pending commitments) is insufficient.
- Releases the commitment exactly once on cancellation or execution.
- Prevents double execution and double cancellation.
- Uses SafeERC20 for the outgoing token transfer; a failed transfer reverts the transaction, including state changes.

## Financial approval flow

- Creating a Vault transfer request is an owner-signed on-chain action and starts the timelock.
- The admin panel must distinguish request creation/approval from later execution.
- Reject/cancel requires an owner-signed cancellation transaction and does not move funds.
- After the delay, execution may be permissionless, but only to the fixed segment address.
- A personal OKX-to-Game-Treasury transfer is a separate ERC-20 transfer signed by the OKX wallet; the Vault cannot pull tokens from that wallet.
- The interface must show the exact chain, contract, method, amount, recipient and estimated gas before opening OKX.

## Player claim authorization — required design before coding

The existing Supabase backend has not yet been connected to an on-chain claim authority. Do not trust a browser, a player-supplied amount, or an ordinary database row as proof of a payable claim.

Before implementing claims, define and test:
1. Which backend component is authoritative for final withdrawable liabilities and how it reconciles against the immutable game ledger.
2. A dedicated claim-signing key held as a server secret, separate from the Supabase service-role key and all user wallet keys.
3. A typed claim authorization binding chain ID, reserve contract, player address, exact amount, unique claim ID, nonce and expiry.
4. A requirement that the player calls from the same verified address that receives the AUC.
5. On-chain replay protection, per-player claimable accounting, reserve-solvency checks and transaction-atomic payout state.
6. Key rotation/revocation controls and an emergency pause path; a compromised signer must not be able to redirect a player's claim to another address.
7. Tests for duplicate claims, expired authorizations, wrong chain, wrong recipient, insufficient reserve and failed token transfers.

Do not add an owner sweep or a general-purpose reserve withdrawal function as a shortcut. The claim authority may only authorize amounts supported by reconciled player liabilities and funded reserve balance.

## Implementation gates

Do not connect real AUC to the game or enable real-value wagering until all of the following exist and pass:
1. Compiled contracts with pinned compiler and dependency versions.
2. Unit, integration, invariant and fuzz tests for all segment boundaries.
3. Tests proving Player Protection cannot transfer to Company or Jackpot.
4. Tests proving Jackpot cannot be used as general game liquidity.
5. Tests proving Game Treasury cannot exceed defined payout exposure.
6. Tests for claim replay protection, idempotency and failed-transfer rollback.
7. Tests for Vault pending-reservation accounting, one-time segment budgets, no cross-segment borrowing, delays, cancellation, emergency cap and pause.
8. Reallocation tests proving only eligible surplus can move, Player Protection liabilities/buffer and Jackpot earmarks are excluded, the 48-hour/10-minute delays and 1,000,000 AUC emergency cap are enforced, and accounting is conserved.
9. Independent security review and jurisdictional legal review.

## Explicit unresolved business rules

The 7% on incoming stakes, 7% on winnings, 93% player allocation, 1% of company share discussed for Jackpot, and separate 1% withdrawal fee are not yet sufficiently defined as a single accounting formula. No segment contract may encode those percentages until the calculation bases, order, refunds/voids, rounding and accounting-cycle cutoffs are formally specified.

Player Protection's required funding target must be derived from actual confirmed withdrawable liabilities plus a stress-tested buffer. It must not be guessed as a fixed percentage of token supply.

## Verification status

Latest verified GitHub Actions run for the current token/Vault/segment transfer-guard source:
- Commit tested: `a2c24bda10e852bae7d2fca2e41b0f67a39130aa`.
- Solidity compilation: **21 files compiled successfully**.
- Hardhat tests: **31 passing, 0 failing**, including direct `transfer` and `transferFrom` rejection for all protected segments and an 80-step deterministic mixed-operation invariant sequence.
- Connection-console tests: **8 passing, 0 failing**.
- Read-only verifier syntax check and fail-closed check: **passed**.
- OKX connection console: production build successful and uploaded as a workflow artifact.
- Workflow: [AUREON contract checks #73](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49158981370).

These are automated development checks, not an independent security audit. Nothing has been deployed to Sepolia or Mainnet.

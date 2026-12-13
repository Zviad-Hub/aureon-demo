# AUREON Segment Contracts — Architecture and Implementation Gates

Status: **DESIGN BASELINE — NOT DEPLOYED, NOT COMPILED, NOT AUDITED**

## Purpose

The AUREON reserve is divided into four independent AUC segment contracts. Each contract has its own token balance, role, accounting and narrowly scoped outflow rules. The Network/Gas Reserve is separate native ETH accounting; it is not an AUC token segment.

## Segment boundaries

### 1. Game Treasury
- Receives only explicit Vault releases and authorized operational funding.
- Funds game-round settlement only under a deterministic, server-authorized settlement protocol.
- Must check both available liquidity and maximum potential round exposure before accepting a wager.
- Cannot spend Player Protection, Jackpot or Company balances.
- If liquidity or settlement integrity checks fail, new wagers stop.

### 2. Player Protection Reserve
- Tracks confirmed withdrawable player liabilities separately from token balance.
- Available surplus = token balance minus all confirmed liabilities and any formally approved buffer.
- Player claims can be paid only to the verified claimant address, with replay protection and an idempotent claim identifier.
- No owner withdrawal, company transfer, jackpot funding or general-purpose sweep.
- A claim must not be marked paid until the token transfer succeeds.
- Underfunding triggers a system-wide new-wager pause signal; it must never be repaired by silently borrowing from another segment.

### 3. Jackpot Treasury
- Accepts only explicit prefunding.
- Maintains a separate balance and per-jackpot earmarks/caps.
- Pays only a qualifying, independently verifiable game result after eligibility checks and required administrative verification.
- Administrative review can verify evidence and approve a claim; it cannot choose a winner, alter randomness or redirect an award.
- No use for game liquidity, company costs or player withdrawals.

### 4. Company Treasury
- Receives only the finalized company allocation under the approved accounting formula.
- No direct access to Player Protection or Jackpot balances.
- Any company withdrawal policy must be separate, logged and timelocked where appropriate.

## Deployment ordering and address wiring

The current Vault draft constructor requires all four recipient addresses to already contain contract code. To avoid circular dependencies:
1. Deploy four segment contracts with the founder OKX address as temporary initializer authority and no Vault configured.
2. Deploy the Vault with the four segment contract addresses.
3. Call each segment's one-time `setVault(vaultAddress)` initializer from the founder wallet.
4. Deploy AUREON Token with the founder wallet and Vault address; fixed supply is minted once.
5. Call the Vault's one-time `configureToken(tokenAddress)`.
6. Verify all four segment vault references, Vault recipient references, token balances, ownership and chain IDs before any transfer.

The segment contracts must reject a zero Vault, reject a second Vault configuration and permit funding only through actual ERC-20 transfers. No private key or signing secret is used by the contracts.

## Vault pending-request accounting

A pending request is a commitment against the Vault balance. The Vault must:
- Track the aggregate amount reserved by all live requests.
- Reject a new request if free balance (balance minus pending commitments) is insufficient.
- Release the commitment exactly once on cancellation or successful execution.
- Prevent double execution and double cancellation.
- Recheck token transfer success before recording completion.

The current preparation branch was updated to add `pendingReserved` accounting in `AureonTreasuryVault.sol`. This is a source change only; compilation and tests have not yet run.

## Financial approval flow

- Creating a Vault transfer request is an owner-signed on-chain action and starts the timelock.
- The admin panel must distinguish request creation/approval from later execution.
- Reject/cancel requires an owner-signed cancellation transaction and does not move funds.
- After the delay, execution may be permissionless, but only to the fixed segment address.
- A personal OKX-to-Game-Treasury transfer is a separate ERC-20 transfer signed by the OKX wallet; the Vault cannot pull tokens from that wallet.
- The interface must show the exact chain, contract, method, amount, recipient and estimated gas before opening OKX.

## Implementation gates

Do not connect real AUC to the game or enable real-value wagering until all of the following exist and pass:
1. Compiled segment contracts with pinned compiler and dependency versions.
2. Unit, integration, invariant and fuzz tests for all segment boundaries.
3. Tests proving Player Protection cannot transfer to Company or Jackpot.
4. Tests proving Jackpot cannot be used as general game liquidity.
5. Tests proving Game Treasury cannot exceed defined payout exposure.
6. Tests for claim replay protection, idempotency and failed-transfer rollback.
7. Tests for Vault pending-reservation accounting, delays, cancellation, emergency cap and pause.
8. Independent security review and jurisdictional legal review.

## Explicit unresolved business rules

The 7% on incoming stakes, 7% on winnings, 93% player allocation, 1% of company share discussed for Jackpot, and separate 1% withdrawal fee are not yet sufficiently defined as a single accounting formula. No segment contract may encode those percentages until the calculation bases, order, refunds/voids, rounding and accounting-cycle cutoffs are formally specified.

Player Protection's required funding target must be derived from actual confirmed withdrawable liabilities plus a stress-tested buffer. It must not be guessed as a fixed percentage of token supply.

## Current status

- Fixed-supply token source exists on the preparation branch.
- Vault source exists and now includes aggregate pending-request reservations.
- Four dedicated segment contracts are **not yet implemented**.
- Admin UI is a written specification only, not a functioning application.
- No AUC token or treasury contract has been deployed.
- No compilation, automated test or audit result is claimed.

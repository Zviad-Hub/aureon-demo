# AUREON / AUC — Founder Decisions and Open Items

Status: **Working record for Sepolia testnet preparation. Not a deployment authorization.**

## Founder-approved direction (13 December 2026)

### Token
- Name: **AUREON**
- Symbol: **AUC**
- Standard: ERC-20, 18 decimals.
- Maximum and one-time total supply: **100,000,000 AUC**.
- Personal allocation: **100,000 AUC** to the founder's confirmed OKX EVM address.
- Treasury allocation: **99,900,000 AUC** to the AUREON Treasury Vault contract.
- No additional mint function.
- First deployment target: **Sepolia testnet only**. No mainnet deployment is authorized.
- Current game remains DEMO_AUC-only. DEMO_AUC is not AUC and has no automatic redemption or conversion.

### Treasury and approval model
- The founder has selected direct personal management through one founder-controlled wallet; no multisig or additional signer wallet is part of the initial owner model. The founder explicitly confirmed on 14 December 2026 that `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc` is both the intended single-wallet Vault/segment owner and the recipient of the 100,000 AUC personal allocation. No other person or signer is to receive governance authority. The address remains subject to fresh in-wallet and Sepolia-network reconfirmation immediately before deployment; this decision is not transaction authorization.
- Treasury reserve is held by a separate smart contract, not a second personal wallet.
- Normal reserve release delay: 48 hours.
- Emergency release delay: 10 minutes.
- Maximum emergency release: 1,000,000 AUC per request.
- Existing emergency Vault releases remain restricted to Game Treasury. Separately, the founder-approved direction is to add a controlled cross-segment reallocation path: 48 hours normally, 10 minutes in emergency, maximum 1,000,000 AUC per emergency request. This reallocation path is not implemented yet and must preserve protected liabilities and earmarks. See [Founder Treasury Reallocation Policy](./AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md).
- Emergency pause must stop risky operations without deleting balances, claims, or player liabilities.
- Administrative interface should show a pending request queue with amount, source, destination, purpose, balances before/after, delay, status, and Approve/Reject actions.
- Wallet signature is required only for owner-authorized on-chain actions. Ordinary finalized player withdrawals do not require founder approval, founder OKX signature or routine admin approval; the player initiates their own claim, backed by an isolated, bounded automatic authorization service.
- Ownership renunciation must be disabled; ownership transfer should use a two-step acceptance flow.

### Segregated financial segments
Each segment must have a separate balance and accounting trail:
- Game Treasury.
- Player Protection Reserve.
- Jackpot Treasury.
- Company Treasury.
- Network/Gas Reserve.

The first four may hold AUC in separate contracts. Ethereum gas is paid in the network's native asset (Sepolia ETH on testnet), not AUC; therefore the Gas Reserve must be accounted for separately and must not be represented as an AUC segment.

No segment may silently borrow another segment's funds. Transfers between segments require an explicit, logged, authorized operation. The founder requires a controlled reallocation ability for eligible surplus in a genuine emergency; it must use the Vault, not direct segment-to-segment transfers. Player Protection liabilities/buffer and committed Jackpot funds are never eligible. Until each segment's own eligibility ledger exists, is tested and independently reviewed, outgoing reallocation from **all four segments, including Company Treasury, must remain disabled**. Company funds may only become eligible after finalized obligations and pending commitments are deducted on-chain. See [Founder Treasury Reallocation Policy](./AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md). Player Protection must not fund company expenses or jackpots. Jackpot funds must be pre-funded and subject to published rules and verification. The Vault now enforces a one-time immutable AUC budget for each segment. Pending and completed releases consume only that segment's own budget; cancellation restores only its own pending allowance. The combined budgets cannot exceed the Vault balance, and any unallocated remainder stays locked. The exact four budget amounts are still an open founder decision and must be approved before deployment.

### Owner actions versus player withdrawals
- Founder OKX approval applies only to owner-controlled Treasury configuration, funding, reallocation, pause/recovery and other owner-authorized actions.
- Ordinary player withdrawals of finalized, funded AUC liabilities are automatic and do not enter the founder's approval queue. The player initiates their own claim; an isolated backend service may authorize only the exact verified liability under strict on-chain limits.
- A player's initial claim transaction may require the player's own wallet signature and native gas. This is not founder approval. Gas sponsorship may be considered later without adding a founder approval step.
- Timelocks for owner-controlled Treasury actions are enforced by the smart contract, not only by the web UI.
- The UI must never display a request as completed until a successful transaction receipt is verified.

## Decisions requiring a finalized economic specification before implementation

1. **7% / 7% game economics:** founder previously agreed to a 7% company share from incoming stakes and a 7% share from winnings, with 93% player allocation. A further 1% of the company's 7% was discussed as a jackpot contribution. The exact calculation base, order of operations, whether jackpot is carved out of the 7% or another pool, treatment of refunds/void rounds, and rounding must be formally reconciled before coding.
2. Withdrawal fee of 1% was discussed as separate from the company share. It must be defined precisely and must not be treated as guaranteed network gas cost.
3. Player Protection target must be set from actual withdrawable liabilities, not a fixed arbitrary percentage. A buffer may be added only after stress modelling.
4. Free-spin welcome credit of 500 is a non-withdrawable **off-chain DEMO_AUC/play credit**, not an allocation of real AUC. Any winnings that become withdrawable require a separately funded and legally reviewed mechanism.
5. Four jackpot tiers and symbol/odds rules require a verifiable game-math specification and independent RNG review. Admin approval may verify eligibility and payout conditions but must not select or alter the winner.

## Deployment blockers

- Confirm the exact active OKX account and Sepolia chain at signing time; the address alone does not prove wallet control.
- Confirm all segment contract addresses and their code before configuring the Vault.
- Compile with pinned Solidity and OpenZeppelin versions.
- Run unit, integration, invariant and fuzz tests; independently review test results.
- Verify deployment bytecode and source.
- Obtain independent smart-contract security audit and jurisdictional legal review before any mainnet or real-value use.
- Confirm the user's explicit approval of the exact deployment transaction and constructor arguments.

## Important architecture boundary

A Vault contract cannot pull AUC out of the founder's personal OKX wallet. A personal-wallet-to-Game-Treasury transfer is a separate ERC-20 transfer initiated and signed by the founder's wallet. The admin application may prepare and explain that transaction, but cannot sign it on the founder's behalf.

This document records design decisions; it does not assert that any token or contract has been deployed.

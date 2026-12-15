# AUC Tokenomics — Working Draft

Status: **SUPPLY DIRECTION APPROVED; GAME ECONOMICS AND DISTRIBUTION RULES STILL REQUIRE FORMALIZATION**

## Approved supply direction
- Maximum and one-time total supply: 100,000,000 AUC.
- Personal allocation: 100,000 AUC to the founder's OKX wallet.
- Treasury allocation: 99,900,000 AUC to the AUREON Treasury Vault.
- No further minting function.
- Initial deployment target: Sepolia testnet only. Testnet AUC has no promised monetary value.

## Intended utility areas (not guarantees)
Candidate utility areas:
- access to eligible AUREON digital services and features;
- optional in-platform payments where lawful and technically appropriate;
- rewards for defined ecosystem contributions, under transparent rules;
- community participation and governance only if a safe governance model is later adopted;
- integrations with future AUREON products.

No utility, return, price, liquidity or exchange listing is guaranteed.

## Treasury segments
Each segment must have a separate balance and accounting trail:
- Game Treasury.
- Player Protection Reserve.
- Jackpot Treasury.
- Company Treasury.
- Network/Gas Reserve (native network asset, not AUC).

The first four may hold AUC in separate contracts. Ethereum gas is paid in the network's native asset (Sepolia ETH on testnet), not AUC. The Gas Reserve must therefore be accounted for separately. The Vault requires a one-time immutable budget for each of the four AUC segments before it can release funds. The combined budgets cannot exceed the Vault's AUC balance; any unallocated remainder stays locked. Exact amounts remain undecided and must not be guessed.

## Game economics — not yet safe to encode
The founder previously agreed to a 7% company share from incoming stakes and a 7% share from winnings, with 93% player allocation. A further 1% of the company's 7% was discussed as a jackpot contribution. Before implementation, the exact calculation base, order of operations, whether jackpot is carved out of the 7% or another pool, treatment of refunds/void rounds, and rounding must be reconciled in a formal paytable and accounting specification.

The 1% withdrawal fee was discussed as separate from the company share. It must be defined precisely and must not be represented as a guaranteed network gas cost.

## Player Protection
- The reserve must cover confirmed withdrawable player liabilities.
- Any additional buffer must be chosen after stress modelling, not guessed.
- Player Protection funds must not fund company expenses, jackpots, or general game operations.
- New wagers must be blocked if the game cannot safely cover its maximum potential payout and existing liabilities.

## Welcome credits and jackpots
- The proposed 500 welcome credits are non-withdrawable off-chain DEMO_AUC/play credits, not real AUC.
- Any winnings that become withdrawable require a separately funded and legally reviewed mechanism.
- Jackpot tiers, odds, symbol combinations, caps, funding and payout rules require a verifiable game-math specification and independent RNG review.
- Admin review may verify eligibility and payout conditions but must not select or alter the winner.

## Required model before any real-value launch
1. Define each utility and why users need AUC.
2. Model circulating supply, unlocks, treasury runway and expected token velocity.
3. Define fees, sinks and rewards without promising profit.
4. Stress-test low adoption, high volatility and liquidity loss.
5. Publish allocation wallet addresses and any vesting contracts after review.
6. Obtain legal, regulatory and independent security review.

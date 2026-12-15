# AUREON AUC — Initial Liquidity Planning Note

Status: **DRAFT — EDUCATIONAL MODEL ONLY — NO FUNDS AUTHORIZED**

## Purpose
This note explains how an AUC/WETH market on Base could be initialized. It is not a commitment to deploy, a price promise, or approval to spend treasury assets.

## Current planning recommendation
- Network candidate: Base.
- Market candidate: AUC/WETH.
- Initial pool style to evaluate: Uniswap v2 full-range pool for operational simplicity.
- Revisit Uniswap v3/v4 only if the team can actively monitor and manage concentrated-liquidity ranges.
- No pool exists and no real AUC token has been deployed.

Uniswap v2 distributes liquidity across the full price range. Uniswap v3/v4 allow liquidity to be concentrated in chosen price ranges; when price leaves a position's range, that position becomes inactive and stops earning fees until price returns. Concentrated liquidity can use capital more efficiently but requires active management.

## How the initial price is determined
For a simple two-token pool, the initial reserve ratio sets the starting spot price:

AUC price in WETH = WETH deposited / AUC deposited

This is only the pool's initial exchange ratio. It is not a guaranteed value, a redemption promise, a stable price, or proof of demand.

Illustrative examples only:

| AUC deposited | WETH deposited | Initial ratio |
|---:|---:|---:|
| 5,000 AUC | 0.05 WETH | 0.00001 WETH per AUC |
| 10,000 AUC | 0.10 WETH | 0.00001 WETH per AUC |
| 20,000 AUC | 0.20 WETH | 0.00001 WETH per AUC |

These examples all use the same ratio and are not proposed funding amounts. At the same ratio, a deeper pool generally absorbs larger trades with less price impact, but it requires more capital. A shallow pool can move sharply from relatively small trades.

## Important risks and controls
1. Never use player deposits, player balances, or funds owed to players as DEX liquidity.
2. Liquidity must come only from a separately approved treasury allocation that can tolerate market risk.
3. Do not promise a fixed ETH redemption rate, guaranteed floor price, buyback, or profit.
4. Before adding liquidity, independently verify the canonical AUC contract, WETH contract on Base, chain ID, pool address, token decimals, and the exact transaction parameters.
5. Compare the initial ratio with a documented, independently reviewed launch rationale. An incorrect ratio can be arbitraged immediately.
6. Decide who controls the LP position or LP tokens. Use a vetted multisig and publish a transparent custody/withdrawal policy.
7. Set written limits for treasury exposure, maximum initial liquidity, replenishment (if any), and emergency withdrawal authority.
8. Monitor pool depth, volume, price impact, slippage, unusual trades, and treasury balances after launch.
9. Obtain independent smart-contract/security review and legal review before public trading.

## Why start with Uniswap v2 for the first evaluation
A full-range v2 pool is operationally simpler than managing a concentrated v3/v4 position with a selected price band. It remains active across the full price range, though it can be less capital-efficient. This is a simplicity-first recommendation for evaluation, not a guarantee that v2 is the best final choice.

## Decisions still required before any real deployment
- Confirm Base as the production network.
- Confirm final token contract after independent review and multisig setup.
- Approve a separate liquidity budget and treasury risk limit.
- Choose exact AUC and WETH amounts only after a financial model and legal review.
- Choose pool implementation and fee policy.
- Approve LP custody, monitoring, reporting, and emergency procedures.
- Publish risk disclosures and avoid any claim that AUC is guaranteed to retain value or be redeemable for ETH.

## Current status
No AUC token, Base treasury, AUC/WETH pool, or real liquidity has been deployed or funded. The Sepolia demo treasury and DEMO_AUC accounting remain separate and unchanged.

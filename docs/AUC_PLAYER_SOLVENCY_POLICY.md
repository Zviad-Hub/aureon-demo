# AUC Player Solvency & Payout Protection Policy

**Status: proposed design for review. Not deployed. Not financial or legal advice.**

This policy exists to prevent AUREON from crediting player winnings that it cannot honor. Player obligations take priority over discretionary treasury use and DEX liquidity.

## 1. Separate the balances

Maintain distinct ledgers and wallets/accounts for:

1. **FREE SPIN** — promotional gameplay-only credit; never withdrawable.
2. **Player-owned AUC** — verified deposits and eligible winnings; withdrawable subject to published rules.
3. **Player payout reserve** — liquid AUC specifically reserved to satisfy outstanding player withdrawal obligations.
4. **Operating treasury** — company funds, not player funds.
5. **DEX liquidity** — separately approved market-making capital; never sourced from player balances or payout reserves.

DEMO_AUC on Sepolia remains a test-only internal credit. It is not the production AUC token and does not promise conversion or an airdrop.

## 2. Core solvency rule

Do not create a withdrawable player credit unless the system can reserve an equal amount of real, available payout assets under the production payout policy.

At all times calculate:

- `player_liability`: all withdrawable player balances plus withdrawal requests already reserved but not yet paid, counted exactly once.
- `payout_reserve`: verified, unencumbered AUC held in the designated payout wallet or a properly controlled on-chain reserve.
- `reserve_ratio = payout_reserve / player_liability` when liability is greater than zero.

**Hard rule:** payout reserve must be at least 100% of player liability before any new withdrawable winnings are credited. Target an operational buffer above 100% (proposed initial target: 120%), subject to treasury and legal review. The 120% is a proposed safety buffer, not a guarantee or approved funding commitment.

Do not count any of the following as payout reserve:
- AUC/WETH DEX liquidity;
- LP positions or uncollected LP fees;
- pending deposits or unconfirmed transfers;
- promotional FREE SPIN;
- unminted future token allocation;
- expected future revenue, fees, or token price appreciation;
- assets held in a wallet whose signing/transfer availability is not verified.

## 3. Safe gameplay crediting

Before a game round can create a withdrawable win:
1. Verify the player's eligible balance and the round's stake.
2. Calculate the maximum payout exposure for the round or game session.
3. Confirm sufficient unreserved payout inventory exists.
4. Atomically reserve the exposure before accepting the round.
5. Settle the round once, using an idempotent round ID.
6. Release unused exposure after settlement.
7. Credit only the actual eligible winnings, while keeping the reserve ratio at or above the required threshold.

If reserve checks fail, fail closed: do not accept a wager or credit an unfunded withdrawable win. Show a clear service-unavailable message; never silently discard a valid already-earned win.

## 4. Withdrawal handling

- Keep the existing minimum withdrawal and fee rules configurable and clearly disclosed.
- Reserve the gross withdrawal amount when a request enters a reserving state.
- Prevent duplicate requests, replay, and double-spend with database transactions/locks and idempotency keys.
- A request marked `approved` is not `paid`.
- Mark `paid` only after the required on-chain transfer is confirmed and the transaction hash is verified.
- If payout execution fails, keep the liability reserved and retry safely or return it to the available player balance through a reconciled, auditable operation. Never erase the obligation.

## 5. Treasury priority and restrictions

Use incoming production funds in this order:
1. Protect and replenish player payout reserve.
2. Pay verified player withdrawals and refunds according to published rules.
3. Fund essential operating costs from the operating allocation.
4. Consider DEX liquidity only from a separately approved surplus allocation.

Never use player deposits, player winnings, or the payout reserve to seed or top up a DEX pool. Do not count DEX liquidity as a redemption promise. Pool price and liquidity can change; liquidity providers face market, smart-contract, and impermanent-loss risks.

## 6. Supply and issuance controls

The current working token model is a 100,000,000 AUC maximum cap and 100,000 AUC initial mint. These are planning figures, not a final public launch authorization.

- The 99,900,000 AUC difference is not minted at launch.
- Future minting must follow a published, approved issuance schedule and multisig governance.
- A future mint is not automatically payout backing: it only counts as reserve after it is minted, transferred to the designated payout reserve, and verified as unencumbered.
- No minting solely to conceal a payout shortfall or to create the appearance of solvency.
- Do not promise that every AUC can be redeemed for ETH or fiat.

## 7. Monitoring and automatic safety gates

Before production, implement:
- real-time reserve and liability reconciliation;
- alerts at reserve ratio below 120%;
- hard stop for new withdrawable credits below 100%;
- hard stop for new wagers that could create unfunded liability;
- withdrawal queue aging and failed-transaction alerts;
- daily public/internal reserve and liability report;
- independent reconciliation between database ledger and on-chain balances;
- emergency pause for new wagering/crediting, without deleting or confiscating existing player claims.

Any safety pause must preserve existing player balances and withdrawal claims. Reopening requires a verified reserve ratio and incident review.

## 8. Launch gates — all required

Do not enable real-money play or production payouts until all are complete:
- production AUC contract deployed and independently reviewed;
- production treasury and payout reserve wallets established with multisig controls;
- payout signing/relayer system secured and tested;
- reserve/liability accounting independently tested;
- round settlement and withdrawal idempotency tests pass;
- Base Sepolia rehearsal completed before Base mainnet;
- monitoring, incident response, and reconciliation operational;
- qualified legal review of the token, game, prizes, and withdrawal model;
- user-facing terms explain fees, eligibility, risks, and what happens during a safety pause.

## 9. Current state

The Sepolia demo remains separate. Real payouts remain disabled. No production AUC token, Base treasury, DEX pool, or funded production payout reserve is asserted by this document. Existing demo withdrawal records must not be represented as on-chain payments.

## 10. Important limitation

A 100% reserve policy materially reduces the risk of unfunded player claims but does not guarantee uninterrupted withdrawals, token market value, exchange liquidity, or legal permissibility. AUC market liquidity and the payout reserve are different pools with different purposes and must be reported separately.

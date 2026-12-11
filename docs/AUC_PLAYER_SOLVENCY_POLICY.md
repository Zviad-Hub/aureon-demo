# AUC Player Solvency & Continuous Gameplay Policy

**Status: proposed design for review. Not deployed. No production funds or real payouts are enabled.**

AUREON's operating principle is simple: **a player must never be credited with a withdrawable win greater than the amount AUREON can actually honor.** The game should remain available in normal operation through advance funding, exposure limits, and automatic replenishment—not by accepting unlimited payout risk and stopping unexpectedly after a player wins.

## 1. Separate the balances

Maintain distinct ledgers and wallets/accounts for:

1. **FREE SPIN** — promotional gameplay-only credit; never withdrawable.
2. **Player-owned AUC** — verified deposits and eligible winnings; withdrawable subject to published rules.
3. **Player payout reserve** — liquid AUC specifically reserved to satisfy outstanding player withdrawal obligations.
4. **Game prize bankroll** — separately funded, available inventory for new game-round winnings. This is not the same as unencumbered company operating cash.
5. **Operating treasury and contingency reserve** — company funds available for operating needs and approved replenishment.
6. **DEX liquidity** — separately approved market-making capital; never sourced from player balances, the payout reserve, or the game prize bankroll.

DEMO_AUC on Sepolia remains a test-only internal credit. It is not the production AUC token and does not promise conversion or an airdrop.

## 2. Core solvency rule

AUREON must not create a withdrawable player credit unless the corresponding real payout obligation is fully backed by verified, available assets.

Track at least:

- `player_liability`: all withdrawable player balances and unpaid withdrawal obligations, counted exactly once.
- `payout_reserve`: verified, unencumbered AUC set aside for those player obligations.
- `game_prize_bankroll`: verified, unencumbered funds available to cover new game winnings, excluding amounts already reserved for player liabilities.
- `reserve_ratio = payout_reserve / player_liability` when liability is greater than zero.

The operational target is a fully funded payout reserve plus an additional safety buffer. A 120% buffer may be evaluated as an initial planning target, but it is not a guarantee or approved funding commitment; its appropriate size must be determined through game-risk and treasury stress testing.

Do not count any of the following as payout or prize backing:
- AUC/WETH DEX liquidity or LP positions;
- pending deposits or unconfirmed transfers;
- promotional FREE SPIN;
- unminted future token allocation;
- expected future revenue, fees, or token price appreciation;
- assets held in a wallet whose signing/transfer availability is not verified;
- the same asset simultaneously as both player-liability reserve and game prize bankroll.

## 3. Continuous gameplay through advance risk controls

The normal solution to limited bankroll is to control exposure **before** a round starts—not to let an unfunded win occur and then stop the game.

Before accepting each round:

1. Verify the player's eligible balance and the stake.
2. Calculate the maximum possible payout using the published paytable, stake, and game rules.
3. Check available game prize bankroll after subtracting all already committed round exposures and player liabilities.
4. Enforce a published maximum bet and maximum payout that fit the available, funded risk budget.
5. Atomically reserve the round's maximum exposure before accepting the round.
6. Settle the round exactly once using an idempotent round ID.
7. Credit the actual eligible winnings and release unused exposure.

The maximum bet/payout limits must be determined from the actual game mathematics, maximum multiplier, concurrent rounds, and stress tests. They must be visible to players before they place a bet. Limits apply only to new rounds; never change the rules or payout of a round already in progress.

**Current demo math finding:** the server paytable's highest symbol is diamond (5.2x per line unit); a five-symbol run with at least one Joker doubles that to 31.2x the total stake when all selected lines win. At the current maximum 1,000 DEMO_AUC stake, the theoretical maximum is 31,200 DEMO_AUC. The SQL settlement constraint currently allows up to 32x as a small validation headroom. The extracted payout module and tests now encode the 31.2x theoretical maximum. This is a test-credit calculation only; it is not a funded production limit.

Treasure/chest bonuses and any other promotional or gameplay reward that becomes withdrawable must also reserve equivalent funded exposure before it is awarded. The same reserve and liability controls apply; a reward must not bypass the game prize bankroll merely because it is issued by a separate claim function.

### Replenishment and continuity

- Maintain a separately funded base game prize bankroll and a company contingency/replenishment reserve.
- Monitor bankroll and committed exposure continuously.
- When the bankroll reaches a predefined replenishment threshold, automatically initiate a transfer from the approved contingency/operating allocation, subject to verified funds and wallet controls.
- Keep a working buffer sized to expected peak exposure and replenishment delays.
- Do not use player deposits or player payout reserves to replenish the game bankroll.
- Do not use DEX liquidity as a source of guaranteed payout funds.

A routine drop in the reserve ratio must trigger alerts and replenishment actions, not an automatic blanket shutdown of the game. If available funding cannot support the previously published maximum bet/payout, lower the limits transparently **before new rounds** while preserving the published odds and payouts for every accepted round.

If all verified prize funding and approved backstops are genuinely exhausted, AUREON must not accept new cash-risk rounds or promise unfunded withdrawable winnings. The only safe fallback is a clearly disclosed non-cash/practice mode until funds are replenished. This is an emergency last resort, not the normal operating plan. No system can guarantee unlimited cash-prize gameplay and full payment with finite backing.

## 4. Withdrawal handling

- Keep the existing minimum withdrawal and fee rules configurable and clearly disclosed.
- Reserve the gross withdrawal amount when a request enters a reserving state.
- Prevent duplicate requests, replay, and double-spend with database transactions/locks and idempotency keys.
- A request marked `approved` is not `paid`.
- Mark `paid` only after the required on-chain transfer is confirmed and the transaction hash is verified.
- If payout execution fails, keep the liability reserved and retry safely or return it to the available player balance through a reconciled, auditable operation. Never erase the obligation.

## 5. Treasury priority and restrictions

Use incoming production funds in this order:

1. Protect and replenish the player payout reserve.
2. Fund the game prize bankroll and its approved contingency buffer.
3. Pay verified player withdrawals and refunds according to published rules.
4. Fund essential operating costs from the operating allocation.
5. Consider DEX liquidity only from a separately approved surplus allocation.

Never use player deposits, player winnings, or the payout reserve to seed or top up a DEX pool. Do not count DEX liquidity as a redemption promise. Pool price and liquidity can change; liquidity providers face market, smart-contract, and impermanent-loss risks.

## 6. Supply and issuance controls

The current working token model is a 100,000,000 AUC maximum cap and 100,000 AUC initial mint. These are planning figures, not a final public launch authorization.

- The 99,900,000 AUC difference is not minted at launch.
- Future minting must follow a published, approved issuance schedule and multisig governance.
- A future mint is not automatically payout backing: it only counts as reserve after it is minted, transferred to the designated reserve, and verified as unencumbered.
- No minting solely to conceal a payout shortfall or to create the appearance of solvency.
- Do not promise that every AUC can be redeemed for ETH or fiat.

## 7. Monitoring and automatic safety controls

Before production, implement:

- real-time reconciliation of player liabilities, payout reserve, game prize bankroll, and committed round exposure;
- alerts at the approved reserve and bankroll thresholds;
- automatic replenishment workflows with verified source funds and audit logs;
- published maximum bet/payout limits recalculated only for future rounds;
- hard prevention of accepting a round whose maximum payout is not fully backed;
- withdrawal queue aging and failed-transaction alerts;
- daily public/internal reserve and liability report;
- independent reconciliation between database ledger and on-chain balances;
- emergency protection for new cash-risk rounds, without deleting, reducing, or confiscating existing player claims.

A safety control must preserve existing player balances and accepted-round outcomes. Reopening cash-risk play after an emergency fallback requires verified funding, reconciliation, and incident review.

## 8. Launch gates — all required

Do not enable real-money play or production payouts until all are complete:

- production AUC contract deployed and independently reviewed;
- production treasury, player payout reserve, game prize bankroll, and contingency funding established with multisig controls;
- payout signing/relayer system secured and tested;
- reserve/liability and committed-exposure accounting independently tested;
- actual game paytable, maximum payout, concurrency, and stress simulations reviewed;
- automatic replenishment and failure handling tested;
- round settlement and withdrawal idempotency tests pass;
- Base Sepolia rehearsal completed before Base mainnet;
- monitoring, incident response, and reconciliation operational;
- qualified legal review of the token, game, prizes, and withdrawal model;
- user-facing terms explain fees, eligibility, limits, and the emergency practice-mode fallback.

## 9. Current state

The Sepolia demo remains separate. Real payouts remain disabled. No production AUC token, Base treasury, DEX pool, funded production payout reserve, game prize bankroll, or replenishment facility is asserted by this document. Existing demo withdrawal records must not be represented as on-chain payments.

## 10. Important limitation

This policy is designed to keep ordinary gameplay running by funding the prize bankroll in advance, automatically replenishing it, and limiting new-round exposure to verified funds. It does not promise unlimited betting, uninterrupted cash-prize mode under every conceivable funding failure, token market value, exchange liquidity, or legal permissibility. Player liabilities, game prize funding, operating funds, and DEX liquidity are separate pools and must be reported separately.


### Concurrent withdrawal requests — database guard

The proposed migration `20261211_aureon_global_withdrawal_reservations.sql` adds a short transaction-scoped global advisory lock around withdrawal creation, followed by the existing per-player lock and row lock. Concurrent requests from different players are therefore serialized only during the small reservation transaction; each request is still validated against that player's own unreserved balance and then committed independently. The insert and the existing payout-job enqueue trigger remain in the same database transaction.

The migration also adds an aggregate, service-role-only summary of outstanding DEMO_AUC withdrawal requests and supporting partial indexes. This summary is an operational view of demo-credit obligations only. It is **not** proof of a real-token treasury reserve, ETH liquidity, or a guarantee that on-chain transfers can be executed.

Before production payouts are enabled, a separate on-chain-backed reserve ledger must be introduced with a verified asset denomination and conversion/quote policy. It must atomically reserve the actual net payout asset across all players, enforce configured daily/per-transaction limits, and reconcile against the treasury balance. The current demo client now creates a per-user request key, retains it in session storage until a successful response, and sends it to the RPC. The database returns the original request for a retry with the same key, so a lost response cannot create a second reservation or payout job. Production still requires end-to-end concurrent integration tests and a real-asset funding ledger; this migration does not enable payouts or alter existing player balances.


# AUREON 5×3 Feature Rules — Freeze Matrix

Status: **DECISION / IMPLEMENTATION GATE — NOT APPROVED GAME RULES**  
Branch: `token/auc-sepolia-foundation`

This matrix defines the exact rule questions that must be answered before a production paytable, evaluator, RTP or maximum exposure can be considered complete. It deliberately does not select symbols, odds, payouts, feature caps or jackpot amounts.

## 1. Immutable configuration identity

Every accepted game configuration must be versioned and content-addressed. A round must bind to one immutable configuration identifier/hash before stake acceptance. The identifier must cover at least:

- Five reel strips and their ordered symbol entries.
- Three visible rows and the exact stop-to-window mapping.
- Win model: fixed paylines, all-ways, clusters or another fully specified model.
- Payline paths or adjacency/ways definition, including tie and overlap rules.
- Symbol definitions and substitution/trigger behavior.
- Paytable and exact integer base-unit payout values.
- Wild/Joker, Scatter and every feature trigger/award rule.
- Free-spin award, retrigger and hard-cap rules.
- Multipliers, their scope, order of application and rounding.
- Jackpot tier, trigger predicate, funding source, cap and contribution rule.
- Stake denomination, stake allocation basis and payout/principal treatment.
- Evaluator version, math-model version and feature-probability model version.

A configuration hash is not proof that the rules are fair or complete; it only identifies the exact bytes being evaluated.

## 2. Rule-freeze matrix

| Area | Must be specified exactly | Required edge cases/tests |
|---|---|---|
| Wild / Joker | Which symbols it substitutes for; excluded symbols; whether it substitutes on every line/way; whether multiple wilds combine; any special wild award | Wild beside Scatter; multiple wilds; wild-only result; competing regular and wild wins; no unintended substitution |
| Scatter | Trigger predicate; whether position/line matters; whether count is across all 15 visible cells; award by count; whether it can pay and trigger simultaneously | Scatter on one reel; multiple scatters on one reel; threshold boundary; scatter + line win; wild/scatter interaction |
| Free spins | Award table; whether initial award is fixed; whether wins are paid per spin or accumulated; whether stake is zero during free spins | Zero-win spin; maximum award; early stop/pause; no stake charged again unless explicitly specified |
| Retriggers | Exact trigger condition during free spins; additional-spin award; whether retrigger is permitted at cap; whether unused spins carry | Trigger at cap−1, at cap, and above cap; repeated retriggers; no unbounded loop |
| Multipliers | Source, scope (symbol/line/spin/feature), additive vs multiplicative composition, order and rounding | Multiple simultaneous multipliers; maximum multiplier; overflow boundary; multiplier with jackpot |
| Bonus selection | Full finite outcome set and exact rational probability for each branch; no hidden/unmodelled branch | Probabilities sum exactly to one; zero/negative weights rejected; each branch maps to a terminal result |
| Jackpot | Trigger predicate from game symbols/combination; tier selection; pre-funded segment; amount/cap; whether jackpot is additional to ordinary prize | Trigger with ordinary win; multiple tiers; cap reached; underfunded pool must block/disable the trigger safely; never charge GAME and JACKPOT twice |
| Principal / stake | Whether stake principal is returned, consumed, or allocated; whether it is included in playerReturn and/or playerOutflow | Win, loss, void, timeout, refund and disputed round; no double counting of principal |
| Rounding | Integer base unit; division order; floor/ceil policy; dust destination; overflow behavior | Smallest stake; odd division; maximum values; cumulative rounding consistency |

## 3. Required evaluator output

For every terminal path, the deterministic evaluator must return:

- `playerReturn`: exact total player value returned under the chosen definition.
- `playerOutflow`: exact total player-directed outflow from all funding sources.
- `playerOutflowBySource`: source-to-amount map (for example GAME and JACKPOT) whose values sum exactly to `playerOutflow`.
- A stable outcome/feature-path identifier for reproducibility.
- Any state needed to prove feature termination and cap enforcement.

The current analyzers require integer `bigint` amounts and exact source reconciliation. The fixed-reel analyzer assumes independent, uniformly selected stops. The finite-outcome analyzer assumes the caller has supplied every possible terminal branch and exact rational weights. Neither analyzer discovers missing game rules automatically.

## 4. Maximum exposure and expected return are different

For each valid terminal path, compute maximum player outflow. Then report maximum by funding source independently. Do not add independent per-source maxima if those maxima occur on mutually exclusive paths and call that a realizable combined payout; also report the maximum combined outflow on one actual terminal path.

Expected RTP must use the exact probability weights for all base and feature paths. A maximum payout is not an RTP estimate, and an RTP estimate does not prove Treasury solvency.

Jackpot commitments must be backed by the Jackpot segment under a separately specified funding policy. Do not count the same jackpot amount as both GAME and JACKPOT exposure.

## 5. Feature termination and bounded work

Every feature path must have a provable finite bound. Required controls:

- Explicit maximum number of free spins and retriggers.
- Explicit maximum feature-step count.
- Explicit multiplier and payout caps.
- No recursive or open-ended feature path.
- No evaluator path that silently truncates a bonus and still reports a valid payout.
- Worst-case computation and gas costs assessed separately from economic maximum payout.

If a rule cannot be exhaustively enumerated, it needs a mathematically justified bounded equivalent and independent tests; Monte Carlo simulation alone is not proof of a maximum.

## 6. Freeze acceptance checklist

- [ ] Approve exact reel strips and symbol frequencies.
- [ ] Approve win model and all line/ways/cluster definitions.
- [ ] Approve Wild/Joker substitution and exceptions.
- [ ] Approve Scatter count and trigger rules.
- [ ] Approve free-spin award, retrigger and hard caps.
- [ ] Approve multiplier scope, composition and rounding.
- [ ] Approve every finite bonus branch and exact probability.
- [ ] Approve symbol-triggered Jackpot tiers, caps and separate funding.
- [ ] Approve stake principal, return, loss and refund accounting.
- [ ] Approve payout integer units and dust policy.
- [ ] Independently reproduce RTP and maximum outflow from the frozen configuration.
- [ ] Bind every round to the immutable configuration hash.

No production wager, player payout or real-value launch may rely on this draft alone.

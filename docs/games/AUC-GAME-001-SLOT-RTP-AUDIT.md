# AUC-GAME-001 — Exact demo RTP and maximum-win audit

**Status:** reproducible analysis of the current DEMO slot implementation only.  
**Not:** an approved AUC paytable, fairness certification, financial recommendation, or release authorization.

## Source rules modeled

The audit mirrors the current server-side implementation in `supabase/functions/hyper-function/index.ts`:

- Each of the 15 grid cells is generated independently.
- Joker probability is exactly 550 / 10,000 = 5.5%.
- Each of the six base symbols has probability (94.5%) / 6 = 15.75%.
- Each selected horizontal row is evaluated independently for its best contiguous run of at least three matching symbols, with Joker substitution and the existing Joker multiplier.
- The row stake is total stake divided by selected row count.
- The server represents paytable multipliers as integer hundredths, sums row payout units, and floors the aggregate result with integer arithmetic to whole demo credits. This avoids binary floating-point underpayment at exact-integer boundaries.

The server's `secureRandomIndex` now uses rejection sampling. The analysis therefore models exactly uniform bounded integers, not the former modulo-reduction distribution. The server payout evaluator also now uses integer hundredths instead of floating-point line multipliers; a regression vector covers the prior underpayment edge case.

## Exact finite-outcome method

A single five-cell row has 7^5 = 16,807 possible symbol sequences. The analyzer enumerates all of them using exact rational probabilities, groups equal row payout multipliers, and combines one, two, or three independent selected rows. It applies the same final whole-credit floor for every allowed stake.

Reproduce with:

```bash
python3 scripts/analyze_aureon_demo_game_math.py
```

The script asserts the exact Joker probability, exact unrounded expected row multiplier and maximum multiplier before printing the full stake/line table.

## Results

- Exact Joker probability: **5.5%**.
- Exact unrounded expected gross return before whole-credit rounding: **80.73953657615625%** of stake.
- Maximum single-row multiplier: **31.2×**.
- Across the nine currently allowed demo stakes and one, two, or three selected rows, whole-credit rounding yields an exact expected RTP range of approximately **77.7166% to 80.7395%**.
- The lower end occurs at stake 5 with three selected rows; dividing five credits into three fractional line stakes and flooring the aggregate result creates the largest relative rounding drag.
- The 32× SQL round cap is above the current 31.2× mathematical maximum, but it is a defensive ceiling, not a payout promise or solvency proof.

## Interpretation and restrictions

1. This is the current demo game's mathematical return under its current symbol distribution and paytable. It is not the user's separate 93% player-pool policy; RTP and treasury allocation are different measures.
2. The current demo paytable's approximately 80.7% unrounded RTP must not silently become the AUC production paytable.
3. The calculation excludes treasure/chest rewards, jackpot awards, refunds, and any feature not represented by the current spin evaluator. Those paths need separate exposure models and funding.
4. The calculation assumes independent cell sampling with the current uniform server RNG mapping. It does not prove entropy quality, server integrity, or verifiable randomness.
5. No AUC odds, RTP target, payout denomination, or real-value release is approved by this document.

# AUREON — 5×3 Game Math and Maximum Exposure Specification

Status: **ENGINEERING SPECIFICATION DRAFT — NO PAYTABLE OR ODDS APPROVED; NOT IMPLEMENTED OR AUDITED**

This document defines how AUREON's slot-game mathematics must be represented, calculated, versioned and funded. It intentionally does not invent symbol probabilities, reel strips, paytable values, RTP targets or a maximum win. Those values must come from a separately reviewed and approved game configuration.

It applies to the planned five-reel, three-row presentation. The visual layout does not itself determine the mathematical model.

## 1. Non-negotiable separation

Keep these concepts distinct:

- **Randomness:** an independently verifiable random seed/request result.
- **Outcome mapping:** deterministic conversion of verified randomness into five reel stops.
- **Game rules:** immutable reel strips, paylines/ways, symbol substitutions, feature rules and paytable for a specific version.
- **Expected return (RTP):** probability-weighted average player return over the defined outcome space.
- **Maximum exposure:** the largest possible player-directed outflow allowed by that exact configuration.
- **Treasury solvency:** actual funded balance remaining after all protected commitments and buffers.

A verifiable random seed does not make an unreviewed paytable safe. A mathematically correct RTP does not prove that the Treasury can cover the largest possible result.

## 2. Immutable configuration required per game version

Every accepted round must freeze and identify a configuration containing at least:

1. gameId and monotonically unique gameVersion.
2. paytableVersion and a cryptographic hash of the complete canonical configuration.
3. Five ordered reel strips, each represented as an explicit sequence of symbol IDs.
4. The exact stop-selection algorithm and randomness protocol/version.
5. The win evaluation model: fixed paylines, all-ways, cluster, or another fully specified model.
6. If paylines are used, the exact ordered row index for every line across all five reels.
7. Symbol rules: wild substitution, scatter counting, multipliers, stacked symbols, bonus triggers and exclusions.
8. Paytable entries, stake basis, payout denomination and integer rounding rules.
9. Feature-state transitions, maximum feature retriggers/steps and termination conditions.
10. Maximum award caps, including feature and jackpot interaction rules.
11. The exact definition of stake principal return, prize and total player outflow.
12. A deterministic evaluator version and test-vector set.

The canonical configuration hash must be stored with the round before the stake is accepted. No admin, backend or frontend setting may change the terms of an already-open round.

## 3. Reel-strip probability model

For reel r, let:

- L_r = total number of stop positions on that reel;
- c_{r,s} = number of positions containing symbol s;
- p_{r,s} = c_{r,s} / L_r = probability of symbol s on a uniformly selected stop.

For five independent uniformly selected reel stops, the probability of a particular five-symbol sequence (s1,...,s5) is:

P(s1,...,s5) = product over r=1..5 of p_{r,sr}.

This simple expression applies to the top symbol on each reel only. A real 5×3 window must be evaluated using the exact strip-stop mapping: each stop determines the three visible positions on that reel, including wraparound behavior. Adjacent visible symbols are not necessarily independent.

Required checks:
- Every reel strip is non-empty and contains only declared symbol IDs.
- Stop indices are within the exact reel length.
- Reel-stop mapping is deterministic and identical in every implementation.
- Any weighting or non-uniform selection is explicit, versioned and independently testable.
- No client-provided symbol or stop can influence the accepted outcome.

## 4. Win evaluation model

The rules must choose one evaluation model and specify it completely.

### Fixed paylines
- Each line is a five-reel row path with exactly one row index per reel.
- The paytable must specify qualifying symbol sequences, direction, minimum length and multiplier.
- State whether multiple line wins can be paid simultaneously and whether lines may overlap.
- Define how wilds, scatters and special symbols interact with each line.

### All-ways or cluster
- Specify the eligible positions and adjacency rules.
- Define how multiple combinations are counted and whether one symbol can contribute to multiple wins.
- Define the exact aggregation and cap order.

### Features and special symbols
- Define trigger conditions, number of free spins/bonus steps, retrigger limits and terminal conditions.
- Define whether feature outcomes use the same reel strips or a separate immutable feature configuration.
- Define whether feature wins are added, multiplied or capped.
- Ensure every possible branch has a finite, calculable maximum outflow. Unbounded or caller-extendable features are forbidden.

A paytable entry must not be interpreted differently by the frontend, backend and contract-side verifier.

## 5. Stake and integer arithmetic

Let S be the exact stake accepted for the round, in AUC base units.

If using N fixed paylines:
- Freeze N and the exact active-line set before accepting the stake.
- Define whether S is a total stake or a per-line stake.
- If S is total stake, define an integer allocation to each line. If S is not divisible by N, the remainder must be assigned by a deterministic disclosed rule or the stake must be rejected.
- Never use floating-point arithmetic for on-chain amounts.
- Every multiplier must have a defined integer scale and rounding direction.
- Round down/up behavior and any residual dust destination must be specified.
- Test minimum stake, maximum stake, one-base-unit boundaries and arithmetic overflow.

No payout formula may depend on a browser display value or a rounded decimal string.

## 6. Maximum player outflow — the funding-critical number

For each immutable game/paytable version and each allowed stake, calculate the greatest total amount that could leave Game Treasury for the player under any valid outcome.

Define:
- P_return = stake principal returned to the player, if the rules return it and Game Treasury is the funding source;
- W_prize = non-jackpot prize/bonus amount owed to the player;
- J_game = jackpot amount paid from Game Treasury, if any (normally jackpot should be separately pre-funded in the Jackpot segment);
- F_refund = principal refund in a valid void/refund path, where applicable.

Then the per-round funding bound must explicitly state which paths are mutually exclusive and calculate:

maxPlayerOutflow = max over all valid terminal paths of (P_return + W_prize + J_game + F_refund)

Do not simply add mutually exclusive win and refund paths together as though both happen in one round. Do not omit a path that can actually occur. If jackpot is paid from a separate Jackpot segment, it is excluded from Game Treasury's own outflow bound but must be covered by a separate Jackpot-segment reserve and included in the system-wide player-payment exposure.

The round's maxPlayerOutflow is reserved before the stake is accepted. The verified result may establish a lower exact payable amount; it may never exceed the frozen maximum. Unused exposure is released only after the result reaches the defined finality state.

### Computing the maximum safely

For a fixed finite five-reel configuration:
1. Enumerate every valid tuple of reel stop positions, or use a formally equivalent exhaustive dynamic-programming method.
2. Construct the exact 5×3 visible window for each tuple.
3. Run the same deterministic win evaluator used by the production protocol.
4. Include all valid feature branches and special-symbol effects.
5. Track the greatest player-directed amount for each allowed stake.
6. Separately evaluate refund/void terminal paths and any separately funded jackpot path.
7. Compare two independently implemented evaluators against shared test vectors.
8. Store the resulting maximum and configuration hash in the reviewed version artifact.

The raw outcome space may be large. Any optimized calculation must be proven equivalent to exhaustive enumeration and tested against small configurations where full enumeration is feasible. A sampled simulation is not proof of a maximum.

## 7. RTP calculation — expected return, not a reserve

For a fixed configuration, theoretical RTP is the probability-weighted expected player return divided by total stake over the specified outcome model.

If x ranges over all possible complete outcomes and p(x) is its exact probability:

RTP = sum over x [p(x) × playerReturn(x)] / stake

The specification must say whether playerReturn(x) includes returned stake principal. Industry-style RTP commonly includes all returned stake and prizes; net profit rate does not. Publish the chosen definition clearly.

Requirements:
- Calculate RTP from exact reel-stop probabilities and the complete feature state machine.
- Include every win, loss, feature, cap, rounding and jackpot rule that affects return.
- If a jackpot is variable or separately funded, publish base-game RTP and jackpot contribution separately, plus a clearly defined combined figure where meaningful.
- Use exact rational arithmetic or sufficiently rigorous bounded arithmetic; document any approximation and its error bound.
- Independently reproduce the result.
- Monte Carlo simulation may be a sanity check, never the sole proof of RTP or maximum exposure.

**RTP is not a maximum payout.** A game can have a moderate expected RTP and still contain a very large rare award. Treasury reservation uses maximum exposure, not average RTP.

## 8. Jackpot separation

The planned jackpot must arise from the game's symbol/combination rules; it is not a separate random draw.

Before enabling a jackpot:
- Define the exact symbol/combination trigger in the immutable paytable.
- Define the funded source, amount, cap, eligibility, claim conditions and published odds.
- Keep the jackpot pool pre-funded and separately accounted in the Jackpot segment.
- Ensure the same jackpot amount is not counted both as Game Treasury exposure and as a separate Jackpot liability.
- If the jackpot is not fully funded, the triggering outcome must not create an unfunded promise. The game version must instead be disabled or use an explicitly published capped prize rule.
- Any first-year promotion must be pre-funded, capped and governed by published rules; manual evidence review may validate eligibility but must not invent or alter the mathematical result.

## 9. Treasury reservation and solvency

For Game Treasury:
- G = actual AUC balance held by Game Treasury;
- R = sum of maximum exposure reserved for all open rounds;
- O = finalized, unpaid Game Treasury obligations;
- S = protected player principal/refund liability held in Game Treasury, if applicable;
- B_G = approved Game Treasury operating buffer;
- P_G = pending source-side reallocation reservation.

available = max(0, G - R - O - S - B_G - P_G)

A new round is accepted only if its full maxPlayerOutflow can be reserved without making available liquidity negative. If principal is held outside Game Treasury, do not subtract it as S here; if it is held inside, it is never free liquidity and must be counted exactly once.

After finalization:
- Move the exact payable amount from open exposure R into unpaid obligation O.
- Release only the unused part of the exposure after finality.
- Reduce O only in the same atomic operation that transfers the exact amount to the fixed Vault/Player Protection route.
- Preserve refund principal as a distinct obligation and source.
- Never use Player Protection, Jackpot or Company segment balances to cover Game Treasury exposure.

The Player Protection solvency calculation remains separate: actual reserve balance minus all unpaid funded liabilities, approved buffer and pending outgoing reallocation.

## 10. Versioning, verification and release gates

A game/paytable version is not eligible for AUC rounds until:
- the canonical config and hash are frozen;
- reel strips, probabilities and complete rules are published/reviewed;
- exact RTP and maximum exposure are independently reproduced;
- all stake tiers have a proven maximum outflow;
- integer rounding and feature termination are specified;
- jackpot is separately funded and reconciled if enabled;
- deterministic test vectors cover every symbol, line, wild/scatter case, feature path, cap and boundary;
- fuzz/property tests establish payout never exceeds reserved exposure;
- a second independent evaluator agrees on all test vectors and maximum calculations;
- the round stores the exact version/hash and rejects mismatches;
- the complete Game Treasury accounting and security gates pass.

A game configuration update creates a new version. It cannot alter open rounds, historical results or already funded liabilities.

## 11. Current unresolved inputs — deliberately not guessed

- Exact reel-strip contents and length for each of the five reels.
- Exact symbol catalogue and count per reel.
- Number and definition of paylines, or selection of another win model.
- Paytable multipliers and whether they apply per line, per way or to total stake.
- Wild/scatter/joker behavior and all feature state transitions.
- Stake tiers and line-stake allocation.
- Principal return/consumption/refund rules and the segment that funds each path.
- Whether jackpot is always separate from Game Treasury and exact prize caps.
- Target RTP and its definition.
- Maximum award cap and maximum total player outflow per stake tier.
- Integer precision, rounding and dust destination.

These are product/math decisions, not values to infer from the visual design or from the 7%/93% business allocation.

## 12. Explicit status

This is a documentation-only specification. No reel strips, paytable, RTP, payout cap or stake tier has been selected. No Solidity, frontend, backend, Supabase data, live DEMO_AUC game, wallet, token balance or deployed contract was changed. No AUC wagering or payout is enabled by this document.

## 13. Legacy DEMO_AUC implementation audit — observed behavior, not approved AUC rules

The repository's current browser game and Supabase Edge Function were inspected as a separate legacy/demo implementation. The following describes what the code currently does; it does **not** approve these values or rules for AUC wagering.

### Observed server-side outcome generation

- The Edge Function creates a 3×5 matrix of independently sampled cells. It does not use five physical/logical reel strips or stop positions.
- Each cell first has a 5.5% Joker branch; otherwise one of six base symbols is selected with nominally equal probability.
- The helper uses a 32-bit random integer followed by the modulo operator. This introduces a small modulo bias for both 10,000 and 6; an AUC implementation must use unbiased bounded sampling or a proof-compatible mapping with an analyzed bias bound.
- The current game therefore does not match the five-reel strip probability model in Sections 3 and 6. The fixed-reel analyzer cannot be applied to this demo distribution without first defining an explicit, equivalent outcome model.

### Observed payout evaluation

- Only selected horizontal rows are evaluated; valid selected row indices are 0, 1 and 2, with duplicates rejected.
- The evaluator scans each selected row for contiguous runs of a target symbol and Joker. A run may begin after the leftmost column; it is not restricted to start at reel one.
- For each selected row, it keeps only the single highest-valued qualifying run across target symbols. It does not sum multiple runs on the same row.
- A qualifying run has length at least three. The current multiplier is the configured symbol coefficient multiplied by (run length − 2), and doubled when the chosen run contains at least one Joker.
- The stake is divided equally among the selected rows; the complete stake is debited once. A fractional line stake is possible, and the server floors the final summed win to a whole demo credit.
- The current server evaluator uses JavaScript floating-point numbers and decimal coefficients. This is acceptable only as an observed demo implementation; it is not suitable as the AUC contract's integer-base-unit payout authority.
- A run made entirely of Jokers can qualify against multiple target symbols; the best target coefficient wins. This interaction must be explicitly decided and tested if Joker rules are carried forward.

### Observed treasure feature

- The server permits a treasure claim after eight winning rounds since the previous claim, not merely after eight spins.
- The three reward choices are based on the stake of the most recent winning round in that eligible set: 1×, ceil(1.5×), or 2× that stake.
- The feature is a separate server/database credit operation in the demo. It is not part of the reel evaluator's per-round payout and has no AUC-funded Jackpot Treasury backing.
- This feature must not be treated as the AUC symbol-triggered Jackpot. The requested AUC jackpot is to arise from a defined symbol/combination outcome and must be separately pre-funded.

### UI and rules consistency notes

- The current UI tutorial says the selected rows share the one-spin stake and do not increase the total cost. The initial static cost-note text contains an older “stake × 3 rows” example, but runtime UI code replaces it with the single-stake message.
- The tutorial lists the six coefficients and Joker doubling, but those values remain demo-only and are not an approved AUC paytable.
- The 5×3 visual board, the independent-cell server generator, and the draft five-reel-strip math model are three distinct representations. They must not be conflated.

### Required disposition

1. Preserve the live DEMO_AUC game unchanged while designing the AUC engine.
2. Treat the observed demo behavior as a candidate product reference only, not as a frozen or approved economic configuration.
3. Before any AUC game version is frozen, explicitly decide whether to retain independent-cell sampling or migrate to five immutable reel strips; decide left-to-right versus anywhere-on-row matching; decide one-best-win versus multi-win aggregation; define stake division and integer rounding; define all-Joker behavior; and decide whether treasure remains separate from the AUC symbol-triggered Jackpot.
4. Build the production evaluator in integer base units and prove its complete maximum outflow. Do not copy the demo's floating-point evaluator or modulo-based random selection into AUC contracts.
5. Add cross-implementation test vectors proving that the browser display, trusted backend/reference evaluator and contract-side result verifier agree exactly for every frozen rules version.

This audit is based on repository source inspection only. It is not a live Supabase audit, independent security audit, probability certification or approval of game economics.

## 14. Exact finite-outcome analysis of the legacy demo evaluator

A standard-library Python enumerator has been added at `scripts/analyze_aureon_demo_game_math.py`. It exhaustively evaluates all (7^5 = 16,807) five-cell row patterns, groups them into 19 payout-multiplier outcomes, and then exhaustively combines one, two or three selected rows. It uses exact rational arithmetic and models the current modulo mapping assuming each `crypto.getRandomValues` Uint32 value is uniform.

### Results for the observed demo rules

- The exact modeled Joker probability is approximately **5.5000034627%**, rather than exactly 5.5%, because `Uint32 % 10,000` is not perfectly uniform.
- Before whole-credit flooring, the exact expected gross return is approximately **80.73957652%** of the stake under the current symbol and payout model.
- After the evaluator's final `Math.floor`, the expected return depends on stake and number of selected rows. Across the currently accepted Edge Function stake values and one to three selected rows, it ranges from approximately **77.71668791%** to **80.73957652%**.
- The maximum row multiplier is exactly **31.2×** the line stake: five consecutive Joker-or-Diamond-compatible cells can produce a five-cell Diamond/Joker run, with the Joker doubling applied. Since selected-row stakes sum to the total stake, the maximum whole-credit award is (lfloor 31.2 	imes stake floor), independent of whether one, two or three rows are selected.
- For stakes 5, 10, 20, 25, 50, 100, 250, 500 and 1,000, the corresponding maximum awards are 156, 312, 624, 780, 1,560, 3,120, 7,800, 15,600 and 31,200 demo credits.

These are mathematical results for the **current legacy DEMO_AUC algorithm only**. They are not a recommended AUC RTP, not a fairness certification, not a prediction of live outcomes, and not an approved player return or business margin. The analysis assumes ideal uniform Uint32 source values; it quantifies the subsequent modulo mapping but does not audit the browser/runtime entropy source or server operations.

### Newly confirmed integration mismatch — do not silently patch live demo

The Edge Function currently accepts stakes `5, 10, 20, 25, 50, 100, 250, 500, 1000`, but the existing database round table and settlement RPC accept only `5, 10, 20, 25`. Therefore, the Edge Function can accept a request that the database then rejects. The SQL constraint allows a maximum win of (32 	imes stake), while the audited evaluator's exact maximum is (31.2 	imes stake). The 32× bound is conservative but does not resolve the accepted-stake mismatch.

The live demo is intentionally left unchanged in this AUC foundation task. Before changing it, reproduce the behavior in a dedicated demo regression test, decide whether the higher stakes are intended, then update the Edge Function allowlist and SQL constraint/RPC together in a separately reviewed change.

### AUC decision gate remains closed

The calculations above do not choose AUC's reel strips, paytable, RTP target, paylines, feature rules, jackpot, stake range, principal custody, or maximum liability. AUC requires its own frozen integer-base-unit configuration, independent probability reproduction, and worst-case exposure proof. Do not copy the legacy demo values into the AUC contracts by default.

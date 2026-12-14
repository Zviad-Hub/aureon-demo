"use strict";

/**
 * Exact analyzer for finite, explicitly weighted outcome spaces.
 * Suitable for enumerated bonus/feature paths; probabilities are rational
 * numbers and must sum exactly to one. This is not a randomness source,
 * production payout engine, or proof that an omitted path cannot occur.
 */
function gcd(a, b) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function rational(numerator, denominator) {
  if (typeof numerator !== "bigint" || typeof denominator !== "bigint") throw new TypeError("rational values must be bigint");
  if (denominator <= 0n) throw new RangeError("rational denominator must be positive");
  const d = gcd(numerator, denominator);
  return { numerator: numerator / d, denominator: denominator / d };
}
function add(a, b) {
  return rational(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
}
function multiply(a, b) {
  return rational(a.numerator * b.numerator, a.denominator * b.denominator);
}
function nonNegativeBigInt(value, name) {
  if (typeof value !== "bigint" || value < 0n) throw new TypeError(name + " must be a non-negative bigint");
  return value;
}

function analyzeFiniteOutcomes({ outcomes, stake }) {
  nonNegativeBigInt(stake, "stake");
  if (stake === 0n) throw new RangeError("stake must be greater than zero");
  if (!Array.isArray(outcomes) || outcomes.length === 0) throw new TypeError("outcomes must be a non-empty array");
  let totalProbability = rational(0n, 1n);
  let expectedReturn = rational(0n, 1n);
  let expectedOutflow = rational(0n, 1n);
  let maximumPlayerReturn = 0n;
  let maximumPlayerOutflow = 0n;
  const maximumOutflowBySource = new Map();
  const expectedOutflowBySource = new Map();

  outcomes.forEach((outcome, index) => {
    if (!outcome || typeof outcome !== "object") throw new TypeError("outcome " + index + " must be an object");
    const probability = rational(outcome.probabilityNumerator, outcome.probabilityDenominator);
    if (probability.numerator <= 0n) throw new RangeError("outcome probabilities must be positive");
    const playerReturn = nonNegativeBigInt(outcome.playerReturn, "playerReturn");
    const playerOutflow = nonNegativeBigInt(outcome.playerOutflow, "playerOutflow");
    if (playerOutflow < playerReturn) throw new RangeError("playerOutflow cannot be less than playerReturn");
    const breakdown = outcome.playerOutflowBySource;
    if (!breakdown || typeof breakdown !== "object" || Array.isArray(breakdown)) throw new TypeError("playerOutflowBySource must be a source-to-bigint object");
    let sourceTotal = 0n;
    for (const [source, amountValue] of Object.entries(breakdown)) {
      if (!source.trim()) throw new TypeError("outflow source names must be non-empty");
      const amount = nonNegativeBigInt(amountValue, "playerOutflowBySource[" + source + "]");
      sourceTotal += amount;
      const priorMax = maximumOutflowBySource.get(source) || 0n;
      if (amount > priorMax) maximumOutflowBySource.set(source, amount);
      const priorExpected = expectedOutflowBySource.get(source) || rational(0n, 1n);
      expectedOutflowBySource.set(source, add(priorExpected, multiply(probability, rational(amount, 1n))));
    }
    if (sourceTotal !== playerOutflow) throw new RangeError("source breakdown must sum exactly to playerOutflow");
    totalProbability = add(totalProbability, probability);
    expectedReturn = add(expectedReturn, multiply(probability, rational(playerReturn, 1n)));
    expectedOutflow = add(expectedOutflow, multiply(probability, rational(playerOutflow, 1n)));
    if (playerReturn > maximumPlayerReturn) maximumPlayerReturn = playerReturn;
    if (playerOutflow > maximumPlayerOutflow) maximumPlayerOutflow = playerOutflow;
  });

  if (totalProbability.numerator !== totalProbability.denominator) throw new RangeError("outcome probabilities must sum exactly to 1");
  const rtp = rational(expectedReturn.numerator, expectedReturn.denominator * stake);
  return Object.freeze({
    outcomeCount: BigInt(outcomes.length),
    expectedPlayerReturnNumerator: expectedReturn.numerator,
    expectedPlayerReturnDenominator: expectedReturn.denominator,
    expectedPlayerOutflowNumerator: expectedOutflow.numerator,
    expectedPlayerOutflowDenominator: expectedOutflow.denominator,
    maximumPlayerReturn,
    maximumPlayerOutflow,
    maximumOutflowBySource: Object.freeze(Object.fromEntries(maximumOutflowBySource)),
    expectedOutflowBySource: Object.freeze(Object.fromEntries(expectedOutflowBySource)),
    rtpNumerator: rtp.numerator,
    rtpDenominator: rtp.denominator,
    limitations: Object.freeze([
      "Only explicitly listed finite outcomes are included; omitted feature paths invalidate the result.",
      "Probabilities are exact rational weights and must sum exactly to one.",
      "The caller must model every feature step, retrigger cap, multiplier, jackpot rule and terminal path.",
      "This analyzer does not establish that probabilities or game rules are fair, complete, approved or cryptographically random."
    ])
  });
}
module.exports = { analyzeFiniteOutcomes };

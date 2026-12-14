"use strict";

/**
 * AUREON fixed-reel math analyzer.
 *
 * Exhaustively enumerates every combination of five independent, uniformly
 * selected reel stops. The caller supplies the deterministic rules evaluator.
 * This module is an off-chain analysis/test utility, not a randomness source,
 * payout authority, wallet, or production game engine.
 */

function gcd(a, b) {
  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a < 0n ? -a : a;
}

function asNonNegativeBigInt(value, label) {
  if (typeof value !== "bigint" || value < 0n) {
    throw new TypeError(label + " must be a non-negative bigint");
  }
  return value;
}

function validateReels(reels) {
  if (!Array.isArray(reels) || reels.length !== 5) {
    throw new TypeError("reels must contain exactly five reel strips");
  }
  reels.forEach((strip, index) => {
    if (!Array.isArray(strip) || strip.length === 0) {
      throw new TypeError("reel " + index + " must be a non-empty array");
    }
    strip.forEach((symbol, stop) => {
      if (typeof symbol !== "string" || symbol.length === 0) {
        throw new TypeError("symbol at reel " + index + ", stop " + stop + " must be a non-empty string");
      }
    });
  });
}

function buildWindow(reels, stops) {
  validateReels(reels);
  if (!Array.isArray(stops) || stops.length !== 5) {
    throw new TypeError("stops must contain exactly five stop indices");
  }
  return reels.map((strip, reelIndex) => {
    const stop = stops[reelIndex];
    if (!Number.isInteger(stop) || stop < 0 || stop >= strip.length) {
      throw new RangeError("invalid stop index for reel " + reelIndex);
    }
    return [0, 1, 2].map(offset => strip[(stop + offset) % strip.length]);
  });
}

function analyzeFixedReelGame({ reels, stake, evaluate }) {
  validateReels(reels);
  asNonNegativeBigInt(stake, "stake");
  if (stake === 0n) throw new RangeError("stake must be greater than zero");
  if (typeof evaluate !== "function") throw new TypeError("evaluate must be a deterministic function");

  let outcomeCount = 0n;
  let totalPlayerReturn = 0n;
  let maximumPlayerOutflow = 0n;
  let maximumPlayerReturn = 0n;
  const totalPlayerOutflowBySource = new Map();
  const maximumPlayerOutflowBySource = new Map();
  const stops = Array(5).fill(0);

  function visit(reelIndex) {
    if (reelIndex === 5) {
      const window = buildWindow(reels, stops);
      const result = evaluate(window, stops.slice());
      if (!result || typeof result !== "object") {
        throw new TypeError("evaluate must return { playerReturn, playerOutflow, playerOutflowBySource }");
      }
      const playerReturn = asNonNegativeBigInt(result.playerReturn, "playerReturn");
      const playerOutflow = asNonNegativeBigInt(result.playerOutflow, "playerOutflow");
      if (playerOutflow < playerReturn) {
        throw new RangeError("playerOutflow cannot be less than playerReturn");
      }
      if (!result.playerOutflowBySource || typeof result.playerOutflowBySource !== "object" || Array.isArray(result.playerOutflowBySource)) {
        throw new TypeError("evaluate must return playerOutflowBySource as a source-to-bigint object");
      }
      const sourceEntries = Object.entries(result.playerOutflowBySource);
      let sourceTotal = 0n;
      for (const [source, amount] of sourceEntries) {
        if (!source.trim()) throw new TypeError("outflow source names must be non-empty");
        sourceTotal += asNonNegativeBigInt(amount, "playerOutflowBySource[" + source + "]");
        const prior = totalPlayerOutflowBySource.get(source) || 0n;
        totalPlayerOutflowBySource.set(source, prior + amount);
        const priorMax = maximumPlayerOutflowBySource.get(source) || 0n;
        if (amount > priorMax) maximumPlayerOutflowBySource.set(source, amount);
      }
      if (sourceTotal !== playerOutflow) {
        throw new RangeError("playerOutflowBySource amounts must sum exactly to playerOutflow");
      }
      outcomeCount += 1n;
      totalPlayerReturn += playerReturn;
      if (playerReturn > maximumPlayerReturn) maximumPlayerReturn = playerReturn;
      if (playerOutflow > maximumPlayerOutflow) maximumPlayerOutflow = playerOutflow;
      return;
    }

    for (let stop = 0; stop < reels[reelIndex].length; stop += 1) {
      stops[reelIndex] = stop;
      visit(reelIndex + 1);
    }
  }

  visit(0);

  const denominator = stake * outcomeCount;
  const divisor = gcd(totalPlayerReturn, denominator);
  return Object.freeze({
    outcomeCount,
    totalPlayerReturn,
    maximumPlayerReturn,
    maximumPlayerOutflow,
    totalPlayerOutflowBySource: Object.freeze(Object.fromEntries(totalPlayerOutflowBySource)),
    maximumPlayerOutflowBySource: Object.freeze(Object.fromEntries(maximumPlayerOutflowBySource)),
    rtpNumerator: totalPlayerReturn / divisor,
    rtpDenominator: denominator / divisor,
    rtpDefinition: "sum of evaluator playerReturn over equally likely stop tuples / (stake × outcome count)",
    limitations: Object.freeze([
      "Assumes independent, uniformly selected stop positions on each reel.",
      "Evaluator must include every deterministic rule represented in the enumerated outcome space and return exact integer base units.",
      "Source breakdown is mandatory and must sum exactly to total player outflow; per-source maxima are reported independently.",
      "Random feature branches require a separately enumerated finite outcome space with explicit probabilities; they are not implied by base-reel enumeration.",
      "Does not model additional random feature steps, progressive jackpots, stake custody, refunds, or Treasury funding unless the evaluator explicitly represents their finite outcomes.",
      "Exhaustive enumeration may be computationally infeasible for production-length strips; any optimized equivalent needs independent proof and tests.",
      "This is an analysis utility, not a production payout engine or randomness verifier."
    ])
  });
}

module.exports = { analyzeFixedReelGame, buildWindow, validateReels };

"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { analyzeFiniteOutcomes } = require("../scripts/aureon-finite-outcomes");

describe("AUREON finite weighted feature outcomes", () => {
  it("computes exact weighted RTP and separate GAME/JACKPOT exposure", () => {
    const result = analyzeFiniteOutcomes({ stake: 10n, outcomes: [
      { probabilityNumerator: 3n, probabilityDenominator: 4n, playerReturn: 0n, playerOutflow: 0n, playerOutflowBySource: {} },
      { probabilityNumerator: 1n, probabilityDenominator: 4n, playerReturn: 20n, playerOutflow: 30n, playerOutflowBySource: { GAME: 20n, JACKPOT: 10n } }
    ] });
    assert.equal(result.rtpNumerator, 1n);
    assert.equal(result.rtpDenominator, 2n);
    assert.equal(result.maximumPlayerReturn, 20n);
    assert.equal(result.maximumPlayerOutflow, 30n);
    assert.equal(result.maximumOutflowBySource.GAME, 20n);
    assert.equal(result.maximumOutflowBySource.JACKPOT, 10n);
    assert.equal(result.expectedOutflowBySource.GAME.numerator, 5n);
    assert.equal(result.expectedOutflowBySource.GAME.denominator, 1n);
  });
  it("supports finite capped-retrigger paths as explicit outcomes", () => {
    const result = analyzeFiniteOutcomes({ stake: 5n, outcomes: [
      { probabilityNumerator: 1n, probabilityDenominator: 2n, playerReturn: 5n, playerOutflow: 5n, playerOutflowBySource: { GAME: 5n } },
      { probabilityNumerator: 1n, probabilityDenominator: 2n, playerReturn: 25n, playerOutflow: 25n, playerOutflowBySource: { GAME: 25n } }
    ] });
    assert.equal(result.maximumPlayerOutflow, 25n);
    assert.equal(result.rtpNumerator, 3n);
    assert.equal(result.rtpDenominator, 1n);
  });
  it("rejects probability totals other than exactly one", () => {
    assert.throws(() => analyzeFiniteOutcomes({ stake: 1n, outcomes: [
      { probabilityNumerator: 1n, probabilityDenominator: 3n, playerReturn: 0n, playerOutflow: 0n, playerOutflowBySource: {} }
    ] }), /sum exactly to 1/);
  });
  it("rejects invalid source reconciliation and negative/non-bigint values", () => {
    assert.throws(() => analyzeFiniteOutcomes({ stake: 1n, outcomes: [
      { probabilityNumerator: 1n, probabilityDenominator: 1n, playerReturn: 0n, playerOutflow: 4n, playerOutflowBySource: { GAME: 3n } }
    ] }), /sum exactly/);
    assert.throws(() => analyzeFiniteOutcomes({ stake: 1n, outcomes: [
      { probabilityNumerator: 1n, probabilityDenominator: 1n, playerReturn: -1n, playerOutflow: 0n, playerOutflowBySource: {} }
    ] }), /non-negative bigint/);
  });
  it("rejects zero stake and non-positive probability weights", () => {
    const outcome = { probabilityNumerator: 1n, probabilityDenominator: 1n, playerReturn: 0n, playerOutflow: 0n, playerOutflowBySource: {} };
    assert.throws(() => analyzeFiniteOutcomes({ stake: 0n, outcomes: [outcome] }), /greater than zero/);
    assert.throws(() => analyzeFiniteOutcomes({ stake: 1n, outcomes: [{ ...outcome, probabilityNumerator: 0n }] }), /probabilities must be positive/);
  });
});

"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { analyzeFixedReelGame, buildWindow, validateReels } = require("../scripts/aureon-game-math");

const tinyReels = [
  ["A", "B"], ["A", "B"], ["A", "B"], ["A", "B"], ["A", "B"]
];

describe("AUREON fixed-reel math analyzer", () => {
  it("constructs the 3-row window with deterministic wraparound", () => {
    assert.deepEqual(buildWindow([["A", "B", "C"], ["D", "E", "F"], ["G", "H", "I"], ["J", "K", "L"], ["M", "N", "O"]], [2, 1, 0, 2, 1]), [
      ["C", "A", "B"], ["E", "F", "D"], ["G", "H", "I"], ["L", "J", "K"], ["N", "O", "M"]
    ]);
  });

  it("exhaustively counts every stop tuple and computes exact RTP fraction", () => {
    const result = analyzeFixedReelGame({
      reels: tinyReels,
      stake: 10n,
      evaluate: window => {
        const win = window.every(reel => reel[0] === "A");
        return { playerReturn: win ? 100n : 0n, playerOutflow: win ? 100n : 0n, playerOutflowBySource: win ? { GAME: 100n } : {} };
      }
    });
    assert.equal(result.outcomeCount, 32n);
    assert.equal(result.totalPlayerReturn, 100n);
    assert.equal(result.maximumPlayerReturn, 100n);
    assert.equal(result.maximumPlayerOutflow, 100n);
    assert.equal(result.rtpNumerator, 5n);
    assert.equal(result.rtpDenominator, 16n);
  });

  it("tracks maximum total outflow independently from RTP return", () => {
    const result = analyzeFixedReelGame({
      reels: tinyReels,
      stake: 10n,
      evaluate: (_window, stops) => ({
        playerReturn: stops[0] === 0 ? 2n : 0n,
        playerOutflow: stops[0] === 0 ? 7n : 0n,
        playerOutflowBySource: stops[0] === 0 ? { GAME: 5n, JACKPOT: 2n } : {}
      })
    });
    assert.equal(result.maximumPlayerReturn, 2n);
    assert.equal(result.maximumPlayerOutflow, 7n);
    assert.equal(result.maximumPlayerOutflowBySource.GAME, 5n);
    assert.equal(result.maximumPlayerOutflowBySource.JACKPOT, 2n);
  });

  it("rejects malformed reels, invalid stakes and non-integer evaluator outputs", () => {
    assert.throws(() => validateReels([["A"]]), /exactly five/);
    assert.throws(() => analyzeFixedReelGame({ reels: tinyReels, stake: 0n, evaluate: () => ({ playerReturn: 0n, playerOutflow: 0n }) }), /greater than zero/);
    assert.throws(() => analyzeFixedReelGame({ reels: tinyReels, stake: 1n, evaluate: () => ({ playerReturn: 1, playerOutflow: 1n, playerOutflowBySource: { GAME: 1n } }) }), /non-negative bigint/);
    assert.throws(() => buildWindow(tinyReels, [0, 0, 0, 0, 2]), /invalid stop index/);
  });

  it("rejects source breakdowns that do not exactly reconcile to total outflow", () => {
    assert.throws(() => analyzeFixedReelGame({
      reels: tinyReels,
      stake: 1n,
      evaluate: () => ({ playerReturn: 0n, playerOutflow: 5n, playerOutflowBySource: { GAME: 4n } })
    }), /sum exactly/);
  });

  it("rejects an evaluator whose outflow is smaller than its return", () => {
    assert.throws(() => analyzeFixedReelGame({
      reels: tinyReels,
      stake: 1n,
      evaluate: () => ({ playerReturn: 2n, playerOutflow: 1n, playerOutflowBySource: { GAME: 1n } })
    }), /cannot be less/);
  });
});

"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { Status, createLedger, available, openRound, confirmStake, finalize, cancelUnstaked, fund } = require("../scripts/aureon-round-ledger-model");
const terms = (id, max = 30n) => ({ id, maxPlayerOutflow: max, playerRef: "opaque-player", playerWallet: "0xplayer", protocolHash: "0xrules" });
describe("AUREON round-ledger reference model (test-only)", () => {
  it("reserves exposure before stake confirmation and prevents overbooking", () => {
    const l = createLedger({ balance: 100n, buffer: 10n }); openRound(l, terms("r1", 60n));
    assert.equal(available(l), 30n); assert.throws(() => openRound(l, terms("r2", 31n)), /unavailable/);
  });
  it("moves exposure into the exact obligation on proof-accepted finalization", () => {
    const l = createLedger({ balance: 100n }); openRound(l, terms("r1")); confirmStake(l, "r1", true);
    const r = finalize(l, "r1", { payableAmount: 22n, proofAccepted: true });
    assert.equal(r.status, Status.RESULT_FINALIZED); assert.equal(l.openExposure, 0n); assert.equal(l.outstandingObligations, 22n);
  });
  it("releases a zero-payable loss without creating an obligation", () => {
    const l = createLedger({ balance: 100n }); openRound(l, terms("r1")); confirmStake(l, "r1", true);
    assert.equal(finalize(l, "r1", { payableAmount: 0n, proofAccepted: true }).status, Status.LOSS_FINALIZED);
    assert.equal(l.openExposure, 0n); assert.equal(l.outstandingObligations, 0n);
  });
  it("allows cancellation only before stake confirmation and releases once", () => {
    const l = createLedger({ balance: 100n }); openRound(l, terms("r1")); cancelUnstaked(l, "r1");
    assert.equal(l.openExposure, 0n); assert.throws(() => cancelUnstaked(l, "r1"), /invalid round state/);
    openRound(l, terms("r2")); confirmStake(l, "r2", true); assert.throws(() => cancelUnstaked(l, "r2"), /invalid round state/);
  });
  it("requires exact verified funding receipt and cannot fund twice", () => {
    const l = createLedger({ balance: 100n }); openRound(l, terms("r1")); confirmStake(l, "r1", true);
    finalize(l, "r1", { payableAmount: 22n, proofAccepted: true });
    assert.throws(() => fund(l, "r1", { exactAmount: 21n, receiptVerified: true }), /exact atomic/);
    assert.equal(l.outstandingObligations, 22n); fund(l, "r1", { exactAmount: 22n, receiptVerified: true });
    assert.equal(l.outstandingObligations, 0n); assert.equal(l.rounds.get("r1").status, Status.SETTLEMENT_FUNDED);
    assert.throws(() => fund(l, "r1", { exactAmount: 22n, receiptVerified: true }), /invalid round state/);
  });
  it("rejects unverified stake/results, payable above exposure and duplicate ids", () => {
    const l = createLedger({ balance: 100n }); openRound(l, terms("r1"));
    assert.throws(() => confirmStake(l, "r1", false), /not accepted/); assert.throws(() => openRound(l, terms("r1")), /duplicate/);
    confirmStake(l, "r1", true); assert.throws(() => finalize(l, "r1", { payableAmount: 31n, proofAccepted: true }), /exceeds/);
    assert.throws(() => finalize(l, "r1", { payableAmount: 1n, proofAccepted: false }), /not accepted/);
  });
  it("requires immutable player and rules identifiers and integer amounts", () => {
    const l = createLedger({ balance: 100n });
    assert.throws(() => openRound(l, { ...terms("r1"), playerWallet: "" }), /required/);
    assert.throws(() => openRound(l, { ...terms("r2"), maxPlayerOutflow: 1 }), /bigint/);
    assert.equal(available(createLedger({ balance: 0n })), 0n);
  });
});

"use strict";

/** Test-only reference model. Not a contract, authorization layer, or custody proof. */
const Status = Object.freeze({ OPEN: "OPEN", STAKE_CONFIRMED: "STAKE_CONFIRMED", RESULT_FINALIZED: "RESULT_FINALIZED", LOSS_FINALIZED: "LOSS_FINALIZED", CANCELLED: "CANCELLED", DISPUTED: "DISPUTED", VOID_PENDING_REFUND: "VOID_PENDING_REFUND", REFUNDED: "REFUNDED", SETTLEMENT_FUNDED: "SETTLEMENT_FUNDED" });
function amount(value, name) {
  if (typeof value !== "bigint" || value < 0n) throw new TypeError(name + " must be a non-negative bigint");
  return value;
}
function createLedger({ balance, buffer = 0n, pendingReallocation = 0n }) {
  amount(balance, "balance"); amount(buffer, "buffer"); amount(pendingReallocation, "pendingReallocation");
  return { balance, buffer, pendingReallocation, openExposure: 0n, outstandingObligations: 0n, rounds: new Map() };
}
function available(ledger) {
  let n = ledger.balance;
  for (const v of [ledger.openExposure, ledger.outstandingObligations, ledger.buffer, ledger.pendingReallocation]) {
    if (v >= n) return 0n;
    n -= v;
  }
  return n;
}
function openRound(ledger, { id, maxPlayerOutflow, playerRef, playerWallet, protocolHash }) {
  amount(maxPlayerOutflow, "maxPlayerOutflow");
  if (!id || ledger.rounds.has(id)) throw new Error("invalid or duplicate round id");
  if (maxPlayerOutflow === 0n || maxPlayerOutflow > available(ledger)) throw new Error("exposure unavailable");
  if (!playerRef || !playerWallet || !protocolHash) throw new Error("immutable round terms required");
  ledger.rounds.set(id, { id, maxPlayerOutflow, playerRef, playerWallet, protocolHash, payableAmount: 0n, status: Status.OPEN });
  ledger.openExposure += maxPlayerOutflow;
  return ledger.rounds.get(id);
}
function confirmStake(ledger, id, proofAccepted) {
  const r = requireStatus(ledger, id, Status.OPEN);
  if (proofAccepted !== true) throw new Error("stake proof not accepted");
  r.status = Status.STAKE_CONFIRMED;
}
function finalize(ledger, id, { payableAmount, proofAccepted }) {
  const r = requireStatus(ledger, id, Status.STAKE_CONFIRMED);
  amount(payableAmount, "payableAmount");
  if (proofAccepted !== true) throw new Error("result proof not accepted");
  if (payableAmount > r.maxPlayerOutflow) throw new Error("payable exceeds reserved exposure");
  ledger.openExposure -= r.maxPlayerOutflow;
  ledger.outstandingObligations += payableAmount;
  r.payableAmount = payableAmount;
  r.status = payableAmount === 0n ? Status.LOSS_FINALIZED : Status.RESULT_FINALIZED;
  return r;
}
function cancelUnstaked(ledger, id) {
  const r = requireStatus(ledger, id, Status.OPEN);
  ledger.openExposure -= r.maxPlayerOutflow;
  r.status = Status.CANCELLED;
}
function fund(ledger, id, { exactAmount, receiptVerified }) {
  const r = requireStatus(ledger, id, Status.RESULT_FINALIZED);
  amount(exactAmount, "exactAmount");
  if (receiptVerified !== true || exactAmount !== r.payableAmount) throw new Error("exact atomic funding receipt required");
  ledger.outstandingObligations -= r.payableAmount;
  r.status = Status.SETTLEMENT_FUNDED;
}
function requireStatus(ledger, id, status) {
  const r = ledger.rounds.get(id);
  if (!r || r.status !== status) throw new Error("invalid round state");
  return r;
}
module.exports = { Status, createLedger, available, openRound, confirmStake, finalize, cancelUnstaked, fund };

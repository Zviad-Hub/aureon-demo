// Pure model for testing the separation of prize bankroll and player claims.
// Database locking and on-chain custody must enforce these rules in production.
export type SolvencyState = {
  prizeBankroll: number;
  committedExposure: number;
  contingencyAvailable: number;
  refillThreshold: number;
  targetAvailableBankroll: number;
  playerPayoutReserve: number;
  playerLiability: number;
};

function assertNonNegativeSafeInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(label + " must be a non-negative safe integer.");
  }
}

function assertPlayerClaimsBacked(state: SolvencyState) {
  assertNonNegativeSafeInteger(state.playerPayoutReserve, "playerPayoutReserve");
  assertNonNegativeSafeInteger(state.playerLiability, "playerLiability");
  if (state.playerPayoutReserve < state.playerLiability) {
    throw new Error("Existing player liabilities are not fully backed.");
  }
}

export function availablePrizeBankroll(state: SolvencyState): number {
  assertNonNegativeSafeInteger(state.prizeBankroll, "prizeBankroll");
  assertNonNegativeSafeInteger(state.committedExposure, "committedExposure");
  if (state.committedExposure > state.prizeBankroll) {
    throw new Error("Committed exposure exceeds the funded prize bankroll.");
  }
  return state.prizeBankroll - state.committedExposure;
}

export function reserveRoundExposure(state: SolvencyState, maxPayout: number): SolvencyState {
  assertPlayerClaimsBacked(state);
  assertNonNegativeSafeInteger(maxPayout, "maxPayout");
  if (maxPayout === 0) throw new Error("maxPayout must be greater than zero.");
  if (availablePrizeBankroll(state) < maxPayout) {
    throw new Error("Insufficient funded prize bankroll for maximum round exposure.");
  }
  return { ...state, committedExposure: state.committedExposure + maxPayout };
}

export function settleRoundExposure(
  state: SolvencyState,
  reservedExposure: number,
  actualWin: number,
): SolvencyState {
  assertPlayerClaimsBacked(state);
  assertNonNegativeSafeInteger(reservedExposure, "reservedExposure");
  assertNonNegativeSafeInteger(actualWin, "actualWin");
  if (reservedExposure > state.committedExposure || actualWin > reservedExposure) {
    throw new Error("Settlement exceeds the round's reserved exposure.");
  }
  if (actualWin > state.prizeBankroll) {
    throw new Error("Prize bankroll cannot fund the settled win.");
  }
  const next = {
    ...state,
    prizeBankroll: state.prizeBankroll - actualWin,
    committedExposure: state.committedExposure - reservedExposure,
    playerPayoutReserve: state.playerPayoutReserve + actualWin,
    playerLiability: state.playerLiability + actualWin,
  };
  if (next.playerPayoutReserve < next.playerLiability) {
    throw new Error("Player payout reserve would be underfunded.");
  }
  return next;
}

export function planAutomaticReplenishment(state: SolvencyState) {
  assertPlayerClaimsBacked(state);
  assertNonNegativeSafeInteger(state.contingencyAvailable, "contingencyAvailable");
  assertNonNegativeSafeInteger(state.refillThreshold, "refillThreshold");
  assertNonNegativeSafeInteger(state.targetAvailableBankroll, "targetAvailableBankroll");
  const available = availablePrizeBankroll(state);
  if (state.targetAvailableBankroll <= state.refillThreshold) {
    throw new Error("Target bankroll must exceed the refill threshold.");
  }
  if (available >= state.refillThreshold) {
    return { transferAmount: 0, stateAfter: { ...state }, availableAfter: available };
  }
  const needed = state.targetAvailableBankroll - available;
  const transferAmount = Math.min(needed, state.contingencyAvailable);
  const stateAfter = {
    ...state,
    prizeBankroll: state.prizeBankroll + transferAmount,
    contingencyAvailable: state.contingencyAvailable - transferAmount,
  };
  return {
    transferAmount,
    stateAfter,
    availableAfter: availablePrizeBankroll(stateAfter),
  };
}

export function payPlayerClaim(state: SolvencyState, amount: number): SolvencyState {
  assertPlayerClaimsBacked(state);
  assertNonNegativeSafeInteger(amount, "amount");
  if (amount === 0 || amount > state.playerLiability || amount > state.playerPayoutReserve) {
    throw new Error("Player claim is not fully covered by the payout reserve.");
  }
  return {
    ...state,
    playerPayoutReserve: state.playerPayoutReserve - amount,
    playerLiability: state.playerLiability - amount,
  };
}

import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  evaluateServerGrid,
  maxPayoutForStake,
  MAX_PAYOUT_MULTIPLIER,
} from "./game_math.ts";
import {
  availablePrizeBankroll,
  payPlayerClaim,
  planAutomaticReplenishment,
  reserveRoundExposure,
  settleRoundExposure,
  type SolvencyState,
} from "./game_solvency.ts";

Deno.test("maximum payout multiplier is 31.2x", () => {
  assertEquals(MAX_PAYOUT_MULTIPLIER, 31.2);
  assertEquals(maxPayoutForStake(1000), 31200);
});

Deno.test("five Jokers on every selected row produce the maximum payout", () => {
  const allJokers = Array.from({ length: 3 }, () => Array(5).fill("joker"));
  const result = evaluateServerGrid(allJokers, 1000, [0, 1, 2]);
  assertEquals(result.winAmount, 31200);
  assertEquals(result.winningRows, [0, 1, 2]);
  assertEquals(result.jokerHit, true);
});

Deno.test("splitting the same stake across one, two, or three lines preserves the maximum total", () => {
  const allJokers = Array.from({ length: 3 }, () => Array(5).fill("joker"));
  assertEquals(evaluateServerGrid(allJokers, 1000, [0]).winAmount, 31200);
  assertEquals(evaluateServerGrid(allJokers, 1000, [0, 1]).winAmount, 31200);
  assertEquals(evaluateServerGrid(allJokers, 1000, [0, 1, 2]).winAmount, 31200);
});

Deno.test("non-winning grid pays zero", () => {
  const grid = [
    ["diamond", "orb", "moon", "key", "coin"],
    ["star", "diamond", "orb", "moon", "key"],
    ["coin", "star", "diamond", "orb", "moon"],
  ];
  assertEquals(evaluateServerGrid(grid, 1000, [0, 1, 2]).winAmount, 0);
});

Deno.test("a contiguous run of at least three matching symbols pays according to the paytable", () => {
  const grid = [
    ["coin", "diamond", "diamond", "diamond", "star"],
    ["star", "orb", "moon", "key", "coin"],
    ["star", "orb", "moon", "key", "coin"],
  ];
  assertEquals(evaluateServerGrid(grid, 100, [0]).winAmount, 520);
});

Deno.test("rejects malformed grids, duplicate lines, and invalid stakes", () => {
  assertThrows(() => evaluateServerGrid([["joker"]], 10, [0]));
  assertThrows(() => evaluateServerGrid(Array.from({ length: 3 }, () => Array(5).fill("joker")), 10, [0, 0]));
  assertThrows(() => evaluateServerGrid(Array.from({ length: 3 }, () => Array(5).fill("joker")), 0, [0]));
  assertThrows(() => maxPayoutForStake(1.5));
});

const fundedState = (overrides: Partial<SolvencyState> = {}): SolvencyState => ({
  prizeBankroll: 50000,
  committedExposure: 0,
  contingencyAvailable: 20000,
  refillThreshold: 15000,
  targetAvailableBankroll: 40000,
  playerPayoutReserve: 10000,
  playerLiability: 10000,
  ...overrides,
});

Deno.test("round exposure reserves the full maximum, not an average win", () => {
  const next = reserveRoundExposure(fundedState(), maxPayoutForStake(1000));
  assertEquals(next.committedExposure, 31200);
  assertEquals(availablePrizeBankroll(next), 18800);
});

Deno.test("prevents accepting a round when funded uncommitted bankroll is insufficient", () => {
  assertThrows(() => reserveRoundExposure(
    fundedState({ prizeBankroll: 30000, committedExposure: 10000 }),
    maxPayoutForStake(1000),
  ));
});

Deno.test("settlement releases unused exposure and transfers actual win into player backing", () => {
  const reserved = reserveRoundExposure(fundedState(), 31200);
  const settled = settleRoundExposure(reserved, 31200, 5000);
  assertEquals(settled.committedExposure, 0);
  assertEquals(settled.prizeBankroll, 45000);
  assertEquals(settled.playerPayoutReserve, 15000);
  assertEquals(settled.playerLiability, 15000);
  assertEquals(availablePrizeBankroll(settled), 45000);
});

Deno.test("rejects a settlement larger than the reserved round exposure", () => {
  const reserved = reserveRoundExposure(fundedState(), 1000);
  assertThrows(() => settleRoundExposure(reserved, 1000, 1001));
});

Deno.test("automatic replenishment uses only the separate contingency fund", () => {
  const state = fundedState({ prizeBankroll: 10000, contingencyAvailable: 30000 });
  const plan = planAutomaticReplenishment(state);
  assertEquals(plan.transferAmount, 30000);
  assertEquals(plan.stateAfter.prizeBankroll, 40000);
  assertEquals(plan.stateAfter.contingencyAvailable, 0);
  assertEquals(plan.availableAfter, 40000);
  assertEquals(plan.stateAfter.playerPayoutReserve, state.playerPayoutReserve);
  assertEquals(plan.stateAfter.playerLiability, state.playerLiability);
});

Deno.test("replenishment is zero above threshold and partial if contingency is insufficient", () => {
  const healthy = planAutomaticReplenishment(fundedState());
  assertEquals(healthy.transferAmount, 0);
  const partial = planAutomaticReplenishment(fundedState({
    prizeBankroll: 10000,
    contingencyAvailable: 5000,
  }));
  assertEquals(partial.transferAmount, 5000);
  assertEquals(partial.availableAfter, 15000);
});

Deno.test("player claims can only be paid from their separately reserved backing", () => {
  const next = payPlayerClaim(fundedState(), 2500);
  assertEquals(next.playerPayoutReserve, 7500);
  assertEquals(next.playerLiability, 7500);
  assertThrows(() => payPlayerClaim(fundedState({ playerPayoutReserve: 1000 }), 2500));
});

Deno.test("does not accept new rounds while existing player claims are underfunded", () => {
  assertThrows(() => reserveRoundExposure(
    fundedState({ playerPayoutReserve: 9000, playerLiability: 10000 }),
    100,
  ));
});
